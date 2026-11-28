#include "SVF-LLVM/LLVMModule.h"
#include "SVF-LLVM/SVFIRBuilder.h"
#include "DDA/ContextDDA.h"
#include "DDA/DDAClient.h"
#include "MemoryModel/PointerAnalysis.h"
#include "Util/CommandLine.h"
#include "WPA/Andersen.h"

#include "llvm/IR/DebugInfoMetadata.h"
#include "llvm/IR/Instructions.h"
#include "llvm/IR/Metadata.h"
#include "llvm/Support/FormatVariadic.h"
#include "llvm/Support/JSON.h"
#include "llvm/Support/raw_ostream.h"

#include <map>
#include <memory>
#include <set>
#include <string>
#include <vector>

using namespace llvm;
using namespace SVF;

static Option<std::string> TCDSourcePrefix(
    "tcd-source-prefix", "Only analyze casts under this source path", "");
static Option<u32_t> TCDEvidenceLimit(
    "tcd-evidence-limit", "Maximum allocation examples per cast", 12);
static Option<bool> TCDUseContext(
    "tcd-context", "Use context-sensitive demand-driven pointer analysis",
    false);

namespace {

struct SourceLocation {
  std::string file;
  unsigned line = 0;
  unsigned column = 0;
};

struct AllocationInfo {
  SourceLocation location;
  std::set<std::string> compatibleTypes;
};

class TCDContextDDA : public ContextDDA {
public:
  TCDContextDDA(SVFIR *pag, DDAClient *client) : ContextDDA(pag, client) {}

  PointerAnalysis *preAnalysis() const { return getAndersenAnalysis(); }
};

static SourceLocation getLocation(const Instruction &instruction) {
  SourceLocation result;
  if (DebugLoc location = instruction.getDebugLoc()) {
    result.file = location->getFilename().str();
    if (!location->getDirectory().empty() &&
        !StringRef(result.file).starts_with("/"))
      result.file = location->getDirectory().str() + "/" + result.file;
    result.line = location.getLine();
    result.column = location.getCol();
  }
  return result;
}

static std::string getMetadataString(const Instruction &instruction,
                                     StringRef name) {
  MDNode *node = instruction.getMetadata(name);
  if (!node || node->getNumOperands() == 0)
    return {};
  if (const auto *text = dyn_cast<MDString>(node->getOperand(0)))
    return text->getString().str();
  return {};
}

static std::set<std::string> getMetadataStrings(const Instruction &instruction,
                                                StringRef name) {
  std::set<std::string> result;
  if (MDNode *node = instruction.getMetadata(name))
    for (const MDOperand &operand : node->operands())
      if (const auto *text = dyn_cast<MDString>(operand.get()))
        result.insert(text->getString().str());
  return result;
}

static bool isMarker(const CallBase &call, StringRef name) {
  const Function *function = call.getCalledFunction();
  return function && function->getName() == name;
}

static std::set<NodeID> getBaseObjects(const Value *pointer,
                                       LLVMModuleSet &moduleSet, SVFIR &pag,
                                       PointerAnalysis &analysis) {
  std::set<NodeID> result;
  if (!moduleSet.hasValueNode(pointer))
    return result;
  NodeID valueNode = moduleSet.getValueNode(pointer);
  const PointsTo &pointsTo = analysis.getPts(valueNode);
  for (NodeID object : pointsTo) {
    if (const BaseObjVar *base = pag.getBaseObject(object))
      result.insert(base->getId());
  }
  return result;
}

static std::set<NodeID> getContextBaseObjects(const Value *pointer,
                                              LLVMModuleSet &moduleSet,
                                              SVFIR &pag,
                                              ContextDDA &analysis) {
  std::set<NodeID> result;
  if (!moduleSet.hasValueNode(pointer))
    return result;
  ContextCond context;
  CxtVar query(context, moduleSet.getValueNode(pointer));
  const CxtPtSet &pointsTo = analysis.computeDDAPts(query);
  for (const CxtVar &object : pointsTo)
    if (const BaseObjVar *base = pag.getBaseObject(object.get_id()))
      result.insert(base->getId());
  return result;
}

static json::Object locationJSON(const SourceLocation &location) {
  return json::Object{{"file", location.file},
                      {"line", location.line},
                      {"column", location.column}};
}

} // namespace

int main(int argc, char **argv) {
  std::vector<std::string> modules = OptionBase::parseOptions(
      argc, argv, "Modern TCD type-confusion analysis",
      "[options] <input-bitcode...>");

  LLVMModuleSet::preProcessBCs(modules);
  LLVMModuleSet::buildSVFModule(modules);
  LLVMModuleSet *moduleSet = LLVMModuleSet::getLLVMModuleSet();

  SVFIRBuilder builder;
  SVFIR *pag = builder.build();

  std::vector<std::pair<const CallBase *, AllocationInfo>> allocations;
  std::vector<const CallBase *> casts;

  for (Module &module : moduleSet->getLLVMModules()) {
    for (Function &function : module) {
      for (BasicBlock &block : function) {
        for (Instruction &instruction : block) {
          const auto *call = dyn_cast<CallBase>(&instruction);
          if (!call)
            continue;
          if (isMarker(*call, "__tcd_allocation_marker")) {
            AllocationInfo allocation{getLocation(instruction),
                                      getMetadataStrings(
                                          instruction, "tcd.actual_types")};
            allocations.emplace_back(call, std::move(allocation));
          } else if (isMarker(*call, "__tcd_cast_marker")) {
            SourceLocation location = getLocation(instruction);
            if (TCDSourcePrefix().empty() ||
                StringRef(location.file).starts_with(TCDSourcePrefix()))
              casts.push_back(call);
          }
        }
      }
    }
  }

  DDAClient client;
  std::unique_ptr<TCDContextDDA> contextAnalysis;
  Andersen *andersenAnalysis = nullptr;
  PointerAnalysis *preAnalysis = nullptr;
  if (TCDUseContext()) {
    contextAnalysis = std::make_unique<TCDContextDDA>(pag, &client);
    contextAnalysis->initialize();
    preAnalysis = contextAnalysis->preAnalysis();
  } else {
    andersenAnalysis = AndersenWaveDiff::createAndersenWaveDiff(pag);
    preAnalysis = andersenAnalysis;
  }

  std::map<NodeID, std::vector<AllocationInfo>> allocationsByObject;
  for (const auto &entry : allocations)
    for (NodeID object : getBaseObjects(entry.first->getArgOperand(0),
                                        *moduleSet, *pag, *preAnalysis))
      allocationsByObject[object].push_back(entry.second);

  unsigned safeCount = 0;
  unsigned unsafeCount = 0;
  unsigned uncertainCount = 0;

  for (const CallBase *cast : casts) {
    std::string target = getMetadataString(*cast, "tcd.target_type");
    std::string source = getMetadataString(*cast, "tcd.source_type");
    std::string kind = getMetadataString(*cast, "tcd.cast_kind");
    unsigned good = 0;
    unsigned bad = 0;
    unsigned unknown = 0;
    json::Array allocationJSON;

    std::set<NodeID> objects;
    if (contextAnalysis)
      objects = getContextBaseObjects(cast->getArgOperand(1), *moduleSet, *pag,
                                      *contextAnalysis);
    else
      objects = getBaseObjects(cast->getArgOperand(1), *moduleSet, *pag,
                               *andersenAnalysis);
    if (objects.empty())
      ++unknown;
    std::set<std::string> seenAllocations;
    for (NodeID object : objects) {
      auto found = allocationsByObject.find(object);
      if (found == allocationsByObject.end()) {
        ++unknown;
        continue;
      }
      for (const AllocationInfo &allocation : found->second) {
        std::string key = allocation.location.file + ":" +
                          std::to_string(allocation.location.line);
        for (const std::string &type : allocation.compatibleTypes)
          key += ":" + type;
        if (!seenAllocations.insert(key).second)
          continue;
        if (allocation.compatibleTypes.empty()) {
          ++unknown;
          continue;
        }
        bool compatible =
            allocation.compatibleTypes.find(target) !=
            allocation.compatibleTypes.end();
        compatible ? ++good : ++bad;
        if (allocationJSON.size() < TCDEvidenceLimit()) {
          json::Array types;
          for (const std::string &type : allocation.compatibleTypes)
            types.push_back(type);
          allocationJSON.push_back(json::Object{
              {"location", locationJSON(allocation.location)},
              {"compatible_types", std::move(types)},
              {"compatible", compatible}});
        }
      }
    }

    std::string verdict;
    if (bad == 0 && unknown == 0 && good > 0) {
      verdict = "safe";
      ++safeCount;
    } else if (bad > 0 && good == 0 && unknown == 0) {
      verdict = "unsafe";
      ++unsafeCount;
    } else {
      verdict = "uncertain";
      ++uncertainCount;
    }

    json::Object result{{"kind", "cast"},
                        {"location", locationJSON(getLocation(*cast))},
                        {"cast_kind", kind},
                        {"source_type", source},
                        {"target_type", target},
                        {"verdict", verdict},
                        {"compatible_allocations", good},
                        {"incompatible_allocations", bad},
                        {"unknown_objects", unknown},
                        {"allocations", std::move(allocationJSON)}};
    outs() << formatv("{0}\n", json::Value(std::move(result)));
  }

  json::Object summary{{"kind", "summary"},
                       {"casts", static_cast<unsigned>(casts.size())},
                       {"safe", safeCount},
                       {"unsafe", unsafeCount},
                       {"uncertain", uncertainCount}};
  outs() << formatv("{0}\n", json::Value(std::move(summary)));

  if (contextAnalysis) {
    contextAnalysis->finalize();
    contextAnalysis.reset();
  } else {
    AndersenWaveDiff::releaseAndersenWaveDiff();
  }
  SVFIR::releaseSVFIR();
  LLVMModuleSet::releaseLLVMModuleSet();
  return 0;
}
