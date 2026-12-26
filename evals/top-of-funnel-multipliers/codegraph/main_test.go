package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestBuildGraphAndImpact(t *testing.T) {
	dir := t.TempDir()
	mustWrite := func(rel, content string) {
		p := filepath.Join(dir, rel)
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	mustWrite("go.mod", "module demo\n\ngo 1.23\n")
	mustWrite("pkg/core/core.go", `package core
func ComputeValue(x int) int { return x + 1 }
`)
	mustWrite("pkg/core/core_test.go", `package core
import "testing"
func TestComputeValue(t *testing.T) { _ = ComputeValue(1) }
`)
	mustWrite("pkg/app/app.go", `package app
import "demo/pkg/core"
func RunApp() int { return core.ComputeValue(41) }
`)
	mustWrite("web/view.js", `import { helperFn } from './util.js';
export function renderPage() { return helperFn(); }
`)
	mustWrite("web/util.js", `export function helperFn() { return 42; }
`)

	g, err := buildGraph(dir)
	if err != nil {
		t.Fatalf("buildGraph failed: %v", err)
	}
	if g.GoFiles != 3 || g.JSFiles != 2 {
		t.Fatalf("expected 3 Go and 2 JS files, got %d Go and %d JS", g.GoFiles, g.JSFiles)
	}
	imp := g.impact([]string{"pkg/core/core.go"}, 10, true)
	foundCaller := false
	for _, r := range imp.DirectCallers {
		if r.Path == "pkg/app/app.go" {
			foundCaller = true
		}
	}
	if !foundCaller {
		t.Fatalf("expected pkg/app/app.go as direct caller, got %+v", imp.DirectCallers)
	}
	// Ensure zero cross-language pollution
	for _, r := range imp.Ranked {
		if r.Path == "web/view.js" || r.Path == "web/util.js" {
			t.Fatalf("cross-language edge leaked into Go impact: %s", r.Path)
		}
	}
	if len(imp.TestTargets) == 0 || imp.TestTargets[0] != "pkg/core/core_test.go" {
		t.Fatalf("expected pkg/core/core_test.go in test targets, got %+v", imp.TestTargets)
	}
	jsImp := g.impact([]string{"web/util.js"}, 10, true)
	foundJS := false
	for _, r := range jsImp.DirectCallers {
		if r.Path == "web/view.js" {
			foundJS = true
		}
	}
	if !foundJS {
		t.Fatalf("expected web/view.js to depend on web/util.js, got %+v", jsImp.DirectCallers)
	}
}
