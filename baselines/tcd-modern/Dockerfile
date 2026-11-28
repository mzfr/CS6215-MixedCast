# syntax=docker/dockerfile:1.7
ARG BUILD_JOBS=8

FROM ubuntu:24.04@sha256:534baea6a22c03a63003dbc8dbe78fe34bc0d7e595d9a9dc9834884ff530eb55 AS base
ARG DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential ca-certificates cmake git libedit-dev libffi-dev \
    libncurses-dev libxml2-dev libz3-dev ninja-build python3 zlib1g-dev \
 && rm -rf /var/lib/apt/lists/*

FROM base AS llvm-builder
ARG BUILD_JOBS
ARG LLVM_REV=3f42567af3d3728c243f5f428629e220c2e37436
COPY patches/llvm-22-tcd-markers.patch /opt/patches/llvm-22-tcd-markers.patch
RUN git clone --filter=blob:none --no-checkout https://github.com/llvm/llvm-project.git /opt/llvm-project \
 && git -C /opt/llvm-project fetch --depth 1 origin "${LLVM_REV}" \
 && git -C /opt/llvm-project checkout --detach "${LLVM_REV}" \
 && git -C /opt/llvm-project apply /opt/patches/llvm-22-tcd-markers.patch
RUN --mount=type=cache,id=mixedcast-llvm22-build,target=/opt/llvm-build \
    cmake -S /opt/llvm-project/llvm -B /opt/llvm-build -G Ninja \
      -DCMAKE_BUILD_TYPE=Release \
      -DLLVM_ENABLE_PROJECTS=clang \
      -DLLVM_TARGETS_TO_BUILD=X86 \
      -DLLVM_ENABLE_RTTI=ON \
      -DLLVM_ENABLE_TERMINFO=OFF \
      -DLLVM_INCLUDE_BENCHMARKS=OFF \
      -DLLVM_INCLUDE_EXAMPLES=OFF \
      -DLLVM_INCLUDE_TESTS=OFF \
      -DCLANG_INCLUDE_TESTS=OFF \
 && cmake --build /opt/llvm-build --parallel "${BUILD_JOBS}" \
      --target clang llvm-link llvm-dis opt \
 && mkdir -p /out \
 && cp -a /opt/llvm-build /out/llvm-build

FROM base
ARG BUILD_JOBS
ARG LLVM_REV=3f42567af3d3728c243f5f428629e220c2e37436
ARG SVF_REV=59c5b688e09538b084a01c3a54e8ef438b0d8203
COPY patches/llvm-22-tcd-markers.patch /opt/patches/llvm-22-tcd-markers.patch
COPY patches/svf-3.4-tcd-support.patch /opt/patches/svf-3.4-tcd-support.patch
RUN git clone --filter=blob:none --no-checkout https://github.com/llvm/llvm-project.git /opt/llvm-project \
 && git -C /opt/llvm-project fetch --depth 1 origin "${LLVM_REV}" \
 && git -C /opt/llvm-project checkout --detach "${LLVM_REV}" \
 && git -C /opt/llvm-project apply /opt/patches/llvm-22-tcd-markers.patch
COPY --from=llvm-builder /out/llvm-build /opt/llvm-build
ENV PATH=/opt/llvm-build/bin:${PATH}
ENV LLVM_DIR=/opt/llvm-build/lib/cmake/llvm

COPY tests /opt/tcd-modern-tests
RUN clang++ -std=c++17 -O0 -g -emit-llvm -c \
      /opt/tcd-modern-tests/mixed-unsafe.cpp -o /opt/tcd-modern-tests/mixed-unsafe.bc \
 && llvm-dis /opt/tcd-modern-tests/mixed-unsafe.bc -o /opt/tcd-modern-tests/mixed-unsafe.ll \
 && grep -q '__tcd_allocation_marker' /opt/tcd-modern-tests/mixed-unsafe.ll \
 && grep -q '__tcd_cast_marker' /opt/tcd-modern-tests/mixed-unsafe.ll

RUN git clone --filter=blob:none --no-checkout https://github.com/SVF-tools/SVF.git /opt/SVF \
 && git -C /opt/SVF fetch --depth 1 origin "${SVF_REV}" \
 && git -C /opt/SVF checkout --detach "${SVF_REV}" \
 && git -C /opt/SVF apply /opt/patches/svf-3.4-tcd-support.patch
COPY analyzer /opt/SVF/svf-llvm/tools/TCDModern
RUN cmake -S /opt/SVF -B /opt/svf-build -G Ninja \
      -DCMAKE_BUILD_TYPE=Release \
      -DBUILD_SHARED_LIBS=ON \
      -DLLVM_DIR=/opt/llvm-build/lib/cmake/llvm \
 && cmake --build /opt/svf-build --parallel "${BUILD_JOBS}"

ENV PATH=/opt/svf-build/bin:${PATH}
ENV LD_LIBRARY_PATH=/opt/svf-build/lib:/opt/llvm-build/lib
CMD ["bash"]
