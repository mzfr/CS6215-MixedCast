/**
 * @name Mixed compatible and incompatible allocation types reach a cast
 * @description Finds explicit casts reached by both an incompatible allocation
 *              and a compatible allocation. The standard CodeQL query
 *              suppresses these mixed-source cases.
 * @kind table
 * @problem.severity warning
 * @security-severity 9.3
 * @precision medium
 * @id cs6215/cpp/mixed-type-confusion-sources
 * @tags security
 *       external/cwe/cwe-843
 */

import cpp
import semmle.code.cpp.dataflow.new.DataFlow

predicate lastField(Field f) {
  exists(Class c | c = f.getDeclaringType() |
    f =
      max(Field cand, int byteOffset |
        cand.getDeclaringType() = c and byteOffset = f.getByteOffset()
      |
        cand order by byteOffset
      )
  )
}

bindingset[f1, offset, c2]
pragma[inline_late]
predicate hasCompatibleFieldAtOffset(Field f1, int offset, Class c2) {
  exists(Field f2 | offset = f2.getOffsetInClass(c2) |
    f2 instanceof BitField
    or
    f1.getUnspecifiedType().getSize() = f2.getUnspecifiedType().getSize()
    or
    lastField(f1) and
    f1.getUnspecifiedType().getSize() <= f2.getUnspecifiedType().getSize()
  )
}

bindingset[c1, c2]
pragma[inline_late]
predicate prefix(Class c1, Class c2) {
  not c1.isPolymorphic() and
  not c2.isPolymorphic() and
  if c1 instanceof Union
  then
    exists(Field f1, int offset |
      not f1 instanceof BitField and
      offset = f1.getOffsetInClass(c1)
    |
      hasCompatibleFieldAtOffset(f1, offset, c2)
    )
  else
    forall(Field f1, int offset |
      not f1 instanceof BitField and
      offset = f1.getOffsetInClass(c1)
    |
      hasCompatibleFieldAtOffset(f1, offset, c2)
    )
}

class UnsafeCast extends Cast {
  private Class toType;

  UnsafeCast() {
    (
      this instanceof CStyleCast
      or
      this instanceof StaticCast
      or
      this instanceof ReinterpretCast
    ) and
    toType = this.getExplicitlyConverted().getUnspecifiedType().stripType() and
    not this.isImplicit() and
    exists(TypeDeclarationEntry tde |
      tde = toType.getDefinition() and
      not tde.isFromUninstantiatedTemplate(_)
    )
  }

  Class getConvertedType() { result = toType }

  bindingset[this, t]
  pragma[inline_late]
  predicate compatibleWith(Type t) {
    t.stripType() = this.getConvertedType()
    or
    prefix(this.getConvertedType(), t.stripType())
    or
    prefix(t.stripType(), this.getConvertedType())
    or
    t.stripType().(Class).getABaseClass+() = this.getConvertedType()
    or
    t.stripType() = this.getConvertedType().getABaseClass+()
  }
}

predicate isSourceImpl(DataFlow::Node source, Class type) {
  exists(AllocationExpr alloc |
    alloc = source.asExpr() and
    type = alloc.getAllocatedElementType().stripType() and
    not exists(
      alloc
          .(NewOrNewArrayExpr)
          .getAllocator()
          .(OperatorNewAllocationFunction)
          .getPlacementArgument()
    )
  ) and
  exists(TypeDeclarationEntry tde |
    tde = type.getDefinition() and
    not tde.isFromUninstantiatedTemplate(_)
  )
}

module Config implements DataFlow::ConfigSig {
  predicate isSource(DataFlow::Node source) { isSourceImpl(source, _) }

  predicate isBarrier(DataFlow::Node node) {
    node instanceof DataFlow::VariableNode
    or
    exists(Class c | c = node.getType().stripType() |
      not c.hasDefinition()
      or
      exists(TypeDeclarationEntry tde |
        tde = c.getDefinition() and
        tde.isFromUninstantiatedTemplate(_)
      )
    )
  }

  predicate isSink(DataFlow::Node sink) { sink.asExpr() = any(UnsafeCast cast).getUnconverted() }

  int fieldFlowBranchLimit() { result = 0 }

  predicate observeDiffInformedIncrementalMode() { none() }
}

module Flow = DataFlow::Global<Config>;

predicate relevantType(DataFlow::Node sink, Class allocatedType) {
  exists(DataFlow::Node source |
    Flow::flow(source, sink) and
    isSourceImpl(source, allocatedType)
  )
}

predicate isSinkImpl(
  DataFlow::Node sink, Class allocatedType, Type convertedType, boolean compatible
) {
  exists(UnsafeCast cast |
    relevantType(sink, allocatedType) and
    sink.asExpr() = cast.getUnconverted() and
    convertedType = cast.getConvertedType()
  |
    if cast.compatibleWith(allocatedType) then compatible = true else compatible = false
  )
}

predicate mixedSink(DataFlow::Node sink, Type convertedType) {
  exists(Class badType | isSinkImpl(sink, badType, convertedType, false)) and
  exists(Class goodType | isSinkImpl(sink, goodType, convertedType, true))
}

from DataFlow::Node source, DataFlow::Node sink, Class allocatedType, UnsafeCast cast, string compatibility
where
  Flow::flow(source, sink) and
  isSourceImpl(source, allocatedType) and
  sink.asExpr() = cast.getUnconverted() and
  mixedSink(sink, cast.getConvertedType()) and
  if cast.compatibleWith(allocatedType)
  then compatibility = "compatible"
  else compatibility = "incompatible"
select sink, sink.getLocation().getFile().getRelativePath(), sink.getLocation().getStartLine(),
  source, source.getLocation().getFile().getRelativePath(), source.getLocation().getStartLine(),
  allocatedType.toString(), cast.getConvertedType().toString(), compatibility
