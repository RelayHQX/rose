cmake_minimum_required(VERSION 3.18.1)
project(rose_jni LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# Resolve TinyASR headers and prebuilt static library from package dir or monorepo root.
set(ROSE_PREBUILT_LIB "${CMAKE_CURRENT_SOURCE_DIR}/prebuilt/${ANDROID_ABI}/libtinyasr.a")
if(NOT EXISTS "${ROSE_PREBUILT_LIB}")
  set(ROSE_PREBUILT_LIB "${CMAKE_CURRENT_SOURCE_DIR}/../../../../../native/build/android/${ANDROID_ABI}/libtinyasr.a")
endif()

if(NOT EXISTS "${ROSE_PREBUILT_LIB}")
  message(FATAL_ERROR "libtinyasr.a not found for ABI ${ANDROID_ABI}. Run scripts/build-android.sh first.")
endif()

set(ROSE_INCLUDE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/include")
if(NOT EXISTS "${ROSE_INCLUDE_DIR}/tinyasr.h")
  set(ROSE_INCLUDE_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../../../../../native/include")
endif()

add_library(tinyasr STATIC IMPORTED)
set_target_properties(tinyasr PROPERTIES
  IMPORTED_LOCATION "${ROSE_PREBUILT_LIB}"
)

add_library(rose_jni SHARED
  rose_jni.cpp
)

target_include_directories(rose_jni PRIVATE
  "${ROSE_INCLUDE_DIR}"
)

find_library(LOG_LIB log)
find_library(ANDROID_LIB android)

target_link_libraries(rose_jni
  tinyasr
  ${LOG_LIB}
  ${ANDROID_LIB}
  m
  dl
)
