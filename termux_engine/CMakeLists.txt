cmake_minimum_required(VERSION 3.10)
project(CognitiveEngine LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_compile_options(-O3 -Wall -Wextra -pthread)

add_executable(cognitive_engine cognitive_engine.cpp)
target_link_libraries(cognitive_engine PRIVATE pthread)
