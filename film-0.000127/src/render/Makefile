# make -j4 OUT=<dir> : one object per shot file, so that a change recompiles only what it touches
OUT ?= build
CXX = g++
CXXFLAGS = -O3 -march=native -ffast-math -fopenmp -std=c++17
UNITS = $(patsubst s_%.h,%,$(wildcard s_*.h))
OBJ = $(UNITS:%=$(OUT)/o/%.o)
all: $(OUT)/still $(OUT)/film
$(OUT)/o/%.o: s_%.h | $(OUT)/o
	@echo '#include "$(CURDIR)/$<"' > $(OUT)/o/$*.cpp
	$(CXX) $(CXXFLAGS) -MMD -c $(OUT)/o/$*.cpp -o $@
$(OUT)/o/main_%.o: %.cpp | $(OUT)/o
	$(CXX) $(CXXFLAGS) -MMD -c $< -o $@
$(OUT)/%: $(OUT)/o/main_%.o $(OBJ)
	$(CXX) $(CXXFLAGS) $^ -o $@
$(OUT)/o:
	mkdir -p $@
-include $(wildcard $(OUT)/o/*.d)
.PHONY: all
.SECONDARY:
