FROM ubuntu:22.04@sha256:b8b6ee6aa931ecd9d0d952abc34dc0e5f7c6a30c6bb71b079fe399fde0329c02

ARG DEBIAN_FRONTEND=noninteractive
ARG OGRE_REV=4e06404ff4d4dafba52ac8b923fa5231de111136
ARG BUILD_JOBS=8

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential ca-certificates clang-14 cmake git libfreetype6-dev \
    libx11-dev libxaw7-dev libxrandr-dev libxt-dev libzzip-dev ninja-build \
 && rm -rf /var/lib/apt/lists/*

RUN git clone --filter=blob:none --no-checkout https://github.com/OGRECave/ogre.git /opt/ogre \
 && git -C /opt/ogre fetch --depth 1 origin "${OGRE_REV}" \
 && git -C /opt/ogre checkout --detach "${OGRE_REV}" \
 && test "$(git -C /opt/ogre rev-parse HEAD)" = "${OGRE_REV}"

RUN cmake -S /opt/ogre -B /opt/ogre-build -G Ninja \
      -DCMAKE_BUILD_TYPE=Release \
      -DCMAKE_C_COMPILER=clang-14 \
      -DCMAKE_CXX_COMPILER=clang++-14 \
      -DCMAKE_C_FLAGS='-O1 -g -fsanitize=undefined -fno-sanitize-recover=undefined' \
      -DCMAKE_CXX_FLAGS='-O1 -g -fsanitize=undefined,vptr -fno-sanitize-recover=undefined' \
      -DOGRE_ASSERT_MODE=0 \
      -DOGRE_STATIC=ON \
      -DOGRE_ENABLE_PRECOMPILED_HEADERS=OFF \
      -DOGRE_BUILD_COMPONENT_BITES=OFF \
      -DOGRE_BUILD_COMPONENT_CSHARP=OFF \
      -DOGRE_BUILD_COMPONENT_JAVA=OFF \
      -DOGRE_BUILD_COMPONENT_PAGING=OFF \
      -DOGRE_BUILD_COMPONENT_PROPERTY=OFF \
      -DOGRE_BUILD_COMPONENT_PYTHON=OFF \
      -DOGRE_BUILD_COMPONENT_RTSHADERSYSTEM=OFF \
      -DOGRE_BUILD_COMPONENT_TERRAIN=OFF \
      -DOGRE_BUILD_COMPONENT_VOLUME=OFF \
      -DOGRE_BUILD_PLUGIN_BSP=OFF \
      -DOGRE_BUILD_PLUGIN_OCTREE=OFF \
      -DOGRE_BUILD_PLUGIN_PCZ=OFF \
      -DOGRE_BUILD_PLUGIN_PFX=OFF \
      -DOGRE_BUILD_RENDERSYSTEM_GL=OFF \
      -DOGRE_BUILD_RENDERSYSTEM_GL3PLUS=OFF \
      -DOGRE_BUILD_RENDERSYSTEM_GLES2=OFF \
      -DOGRE_BUILD_RENDERSYSTEM_TINY=OFF \
      -DOGRE_BUILD_RENDERSYSTEM_VULKAN=OFF \
      -DOGRE_BUILD_SAMPLES=OFF \
      -DOGRE_BUILD_TESTS=OFF \
      -DOGRE_BUILD_TOOLS=OFF \
 && cmake --build /opt/ogre-build --target OgreMain --parallel "${BUILD_JOBS}"

COPY results/confirmed /opt/evidence
COPY reproduction/ogre/run.sh /opt/run.sh

RUN archive=$(find /opt/ogre-build -type f -name 'libOgreMainStatic.a' | head -1) \
 && test -n "${archive}" \
 && for id in ogre-0008 ogre-0009 ogre-0010; do \
      clang++-14 -std=c++17 -O1 -g -fsanitize=undefined,vptr \
        -fno-sanitize-recover=undefined \
        -I /opt/ogre-build/include -I /opt/ogre/OgreMain/include -I /opt/ogre/include \
        "/opt/evidence/${id}/harness.cpp" "${archive}" -lpthread -ldl \
        -o "/opt/${id}"; \
    done \
 && chmod +x /opt/run.sh

WORKDIR /opt
CMD ["/opt/run.sh"]
