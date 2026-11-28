FROM ubuntu:22.04@sha256:b8b6ee6aa931ecd9d0d952abc34dc0e5f7c6a30c6bb71b079fe399fde0329c02

ARG DEBIAN_FRONTEND=noninteractive
ARG CODEQL_VERSION=2.27.1
ARG CODEQL_SHA256=6ad2cead390cecf62dd59ae7ffd673d216902a9c00975ce107a362464a8b891e
ARG CPP_QUERIES_VERSION=1.9.0
ARG CHAKRACORE_REV=c3ead3f8a6e0bb8e32e043adc091c68cba5935e9
ARG HERMES_REV=8eff1a6ac16c336ca7cf7ad4cc947e420bfc8ef2
ARG OGRE_REV=4e06404ff4d4dafba52ac8b923fa5231de111136
ARG OPENSCENEGRAPH_REV=2e4ae2ea94595995c1fc56860051410b0c0be605
ARG SCUMMVM_REV=dee22f64869d2bc0045a77be75072372403faf39

LABEL org.opencontainers.image.title="CS6215 C++ type-confusion evaluation"
LABEL org.opencontainers.image.description="Pinned CodeQL environment and five evaluation subjects"

RUN apt-get update && apt-get install -y --no-install-recommends \
    autoconf \
    automake \
    bison \
    build-essential \
    ca-certificates \
    clang-14 \
    cmake \
    curl \
    flex \
    g++ \
    gcc \
    git \
    gperf \
    jq \
    libbrotli-dev \
    libcurl4-openssl-dev \
    libdouble-conversion-dev \
    libfaad-dev \
    libflac-dev \
    libfluidsynth-dev \
    libfreetype6-dev \
    libgif-dev \
    libgoogle-glog-dev \
    libgl1-mesa-dev \
    libglu1-mesa-dev \
    libhwy-dev \
    libicu-dev \
    libimath-dev \
    libjpeg-dev \
    liblz4-dev \
    libmad0-dev \
    libmpeg2-4-dev \
    libncurses-dev \
    libogg-dev \
    libpng-dev \
    libreadline-dev \
    libssl-dev \
    libsdl2-dev \
    libtiff-dev \
    libtool \
    libunwind-dev \
    libwebp-dev \
    libxml2-dev \
    libvorbis-dev \
    libxaw7-dev \
    libxrandr-dev \
    libxrender-dev \
    libxt-dev \
    libzstd-dev \
    lld-14 \
    make \
    nasm \
    ninja-build \
    perl \
    pkg-config \
    python-is-python3 \
    python3 \
    python3-pip \
    python3-setuptools \
    unzip \
    uuid-dev \
    xz-utils \
    yasm \
    zip \
    zlib1g-dev \
 && rm -rf /var/lib/apt/lists/*

RUN set -eux; \
    curl -L --fail --retry 3 \
      -o /tmp/codeql.zip \
      "https://github.com/github/codeql-cli-binaries/releases/download/v${CODEQL_VERSION}/codeql-linux64.zip"; \
    echo "${CODEQL_SHA256}  /tmp/codeql.zip" | sha256sum -c -; \
    unzip -q /tmp/codeql.zip -d /opt; \
    mv /opt/codeql "/opt/codeql-${CODEQL_VERSION}"; \
    ln -s "/opt/codeql-${CODEQL_VERSION}/codeql" /usr/local/bin/codeql; \
    rm /tmp/codeql.zip; \
    codeql version

ENV CODEQL_VERSION=2.27.1 \
    CODEQL_CPP_QUERIES_VERSION=1.9.0 \
    CODEQL_PACKS=/opt/codeql-packs \
    SUBJECTS_ROOT=/opt/subjects \
    PATH=/opt/codeql-2.27.1:${PATH}

RUN mkdir -p /opt/codeql-packs \
 && codeql pack download --dir /opt/codeql-packs "codeql/cpp-queries@${CPP_QUERIES_VERSION}"

COPY method/type-confusion-codeql /opt/type-confusion-query
RUN codeql pack install /opt/type-confusion-query

RUN set -eux; \
    mkdir -p /opt/subjects; \
    clone_at() { \
      name="$1"; url="$2"; rev="$3"; \
      git clone --filter=blob:none --no-checkout "$url" "/opt/subjects/$name"; \
      git -C "/opt/subjects/$name" fetch --depth 1 origin "$rev"; \
      git -C "/opt/subjects/$name" checkout --detach "$rev"; \
      test "$(git -C "/opt/subjects/$name" rev-parse HEAD)" = "$rev"; \
    }; \
    clone_at chakracore https://github.com/chakra-core/ChakraCore.git "$CHAKRACORE_REV"; \
    clone_at hermes https://github.com/facebook/hermes.git "$HERMES_REV"; \
    clone_at ogre https://github.com/OGRECave/ogre.git "$OGRE_REV"; \
    clone_at openscenegraph https://github.com/openscenegraph/OpenSceneGraph.git "$OPENSCENEGRAPH_REV"; \
    clone_at scummvm https://github.com/scummvm/scummvm.git "$SCUMMVM_REV"; \
    git -C /opt/subjects/hermes submodule update --init --recursive

RUN set -eux; \
    test "$(codeql version --format=terse)" = "${CODEQL_VERSION}"; \
    test -f "/opt/codeql-packs/codeql/cpp-queries/${CPP_QUERIES_VERSION}/Security/CWE/CWE-843/TypeConfusion.ql"; \
    test -f /opt/type-confusion-query/MixedTypeConfusion.ql; \
    test "$(git -C /opt/subjects/chakracore rev-parse HEAD)" = "$CHAKRACORE_REV"; \
    test "$(git -C /opt/subjects/hermes rev-parse HEAD)" = "$HERMES_REV"; \
    test "$(git -C /opt/subjects/ogre rev-parse HEAD)" = "$OGRE_REV"; \
    test "$(git -C /opt/subjects/openscenegraph rev-parse HEAD)" = "$OPENSCENEGRAPH_REV"; \
    test "$(git -C /opt/subjects/scummvm rev-parse HEAD)" = "$SCUMMVM_REV"

WORKDIR /work
CMD ["bash"]
