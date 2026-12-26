// Zero-dependency SpannerCG-style codebase caller/dependency/impact graph generator
// for Go (stdlib go/parser + go/ast), JS/TS/MJS, and HTML/CSS templates.
// Supports pure static AST graph as well as implicit contract edges (spine verbs,
// HTTP routes, HTML static refs) and hub-damped 2-hop impact ranking.
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

type Symbol struct {
	Name     string   `json:"name"`
	Kind     string   `json:"kind"`
	Receiver string   `json:"receiver,omitempty"`
	File     string   `json:"file"`
	Package  string   `json:"package"`
	Line     int      `json:"line"`
	Exported bool     `json:"exported"`
	Lang     string   `json:"lang"`
	Calls    []string `json:"calls,omitempty"`
}

type FileNode struct {
	Path      string   `json:"path"`
	Lang      string   `json:"lang"`
	Package   string   `json:"package"`
	IsTest    bool     `json:"is_test"`
	Lines     int      `json:"lines"`
	Imports   []string `json:"imports"`
	Symbols   []string `json:"symbols"`
	Calls     []string `json:"calls"`
	Contracts []string `json:"contracts,omitempty"`
}

type Graph struct {
	Root           string               `json:"root"`
	Module         string               `json:"module"`
	BuildMs        float64              `json:"build_ms"`
	FileCount      int                  `json:"file_count"`
	GoFiles        int                  `json:"go_files"`
	JSFiles        int                  `json:"js_files"`
	HTMLFiles      int                  `json:"html_files"`
	SymbolCount    int                  `json:"symbol_count"`
	StaticEdges    int                  `json:"static_edges"`
	ContractEdges  int                  `json:"contract_edges"`
	Files          map[string]*FileNode `json:"files"`
	Symbols        []Symbol             `json:"symbols"`
	PkgImportBy    map[string][]string  `json:"-"`
	FileImports    map[string][]string  `json:"file_imports"`
	FileImported   map[string][]string  `json:"file_imported"`
	CallEdges      map[string][]string  `json:"call_edges"`
	CallerEdges    map[string][]string  `json:"caller_edges"`
	ContractLinks  map[string][]string  `json:"contract_links"`
	TestMap        map[string][]string  `json:"test_map"`
	TestCallMap    map[string][]string  `json:"-"` // test files that directly call symbols of a file
}

type RankedFile struct {
	Path    string   `json:"path"`
	Score   float64  `json:"score"`
	Reasons []string `json:"reasons"`
}

type ImpactResult struct {
	Seeds           []string     `json:"seeds"`
	Mode            string       `json:"mode"`
	QueryMs         float64      `json:"query_ms"`
	Ranked          []RankedFile `json:"ranked"`
	DirectCallers   []RankedFile `json:"direct_callers"`
	DirectDeps      []RankedFile `json:"direct_deps"`
	ContractPeers   []RankedFile `json:"contract_peers,omitempty"`
	TwoHopImpact    []RankedFile `json:"two_hop_impact"`
	TestTargets     []string     `json:"test_targets"`
	PackageSiblings []string     `json:"package_siblings"`
	CompactBrief    string       `json:"compact_brief"`
	BriefBytes      int          `json:"brief_bytes"`
}

var (
	reJSImportFrom = regexp.MustCompile(`(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]`)
	reJSRequire    = regexp.MustCompile(`require\(\s*['"]([^'"]+)['"]\s*\)`)
	reJSFunc       = regexp.MustCompile(`(?m)^(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)`)
	reJSConstFn    = regexp.MustCompile(`(?m)^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:async\s+)?(?:\([^)]*\)|[A-Za-z_$][A-Za-z0-9_$]*)\s*=>`)
	reJSClass      = regexp.MustCompile(`(?m)^(?:export\s+(?:default\s+)?)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)`)
	reJSCall       = regexp.MustCompile(`\b([A-Za-z_$][A-Za-z0-9_$]*)\s*\(`)
	// Implicit contract extractors (Overmind spine events/verbs, HTTP paths, HTML static assets)
	reSpineCall    = regexp.MustCompile(`\.(?:See|Do|Handle|On|Watch)\([^,]*,\s*"([a-z][a-z0-9_.-]{2,40})"`)
	reEventKind    = regexp.MustCompile(`"([a-z]{2,16}\.[a-z][a-z0-9_-]{2,24})"`)
	reHTTPPath     = regexp.MustCompile(`"(/(?:api|work|things|static|tavern|webhook|marks|posts|threads|fill|find|missed|talk|status|keys|live|events|stream)[/a-zA-Z0-9_.-]*)"`)
	reAssetRef     = regexp.MustCompile(`(?:src|href)=["']/?(?:static/)?([A-Za-z0-9_./-]+\.(?:js|mjs|css|html))["']`)
	reTemplateRef  = regexp.MustCompile(`"([a-zA-Z0-9_-]+\.html)"`)
	jsKeywords     = map[string]bool{
		"if": true, "for": true, "while": true, "switch": true, "catch": true, "return": true,
		"function": true, "async": true, "await": true, "new": true, "typeof": true, "import": true,
		"super": true, "constructor": true, "log": true, "error": true, "warn": true, "push": true,
		"map": true, "filter": true, "forEach": true, "reduce": true, "join": true, "split": true,
		"slice": true, "replace": true, "match": true, "test": true, "trim": true, "keys": true,
		"values": true, "entries": true, "stringify": true, "parse": true, "addEventListener": true,
		"querySelector": true, "querySelectorAll": true, "getElementById": true, "createElement": true,
		"setAttribute": true, "getAttribute": true, "appendChild": true, "classList": true, "has": true,
		"get": true, "set": true, "delete": true, "add": true, "includes": true, "indexOf": true,
		"startsWith": true, "endsWith": true, "toLowerCase": true, "toUpperCase": true, "sort": true,
		"fetch": true, "then": true, "resolve": true, "reject": true, "Promise": true, "Number": true,
		"String": true, "Boolean": true, "Array": true, "Object": true, "Date": true, "Math": true,
		"JSON": true, "Error": true, "RegExp": true, "Set": true, "Map": true, "URL": true,
	}
	goNoiseCalls = map[string]bool{
		"len": true, "cap": true, "make": true, "new": true, "append": true, "copy": true,
		"close": true, "delete": true, "panic": true, "recover": true, "min": true, "max": true,
		"clear": true, "string": true, "int": true, "int64": true, "uint64": true, "byte": true,
		"bool": true, "error": true, "any": true, "float64": true, "Sprint": true, "Sprintf": true,
		"Errorf": true, "Println": true, "Printf": true, "Fprintln": true, "Fprintf": true,
		"Error": true, "String": true, "Close": true, "Write": true, "Read": true, "Lock": true,
		"Unlock": true, "RLock": true, "RUnlock": true, "Add": true, "Done": true, "Wait": true,
		"Now": true, "Since": true, "After": true, "Sleep": true, "New": true, "Is": true, "As": true,
		"TrimSpace": true, "HasPrefix": true, "HasSuffix": true, "Contains": true, "Join": true,
		"Split": true, "Fields": true, "Marshal": true, "Unmarshal": true, "Open": true, "Stat": true,
		"ReadFile": true, "WriteFile": true, "MkdirAll": true, "Remove": true, "RemoveAll": true,
		"Fatal": true, "Fatalf": true, "T": true, "Run": true, "Helper": true,
		"Background": true, "WithCancel": true, "WithTimeout": true, "Err": true, "Ok": true,
	}
)

func readGoModule(root string) string {
	b, err := os.ReadFile(filepath.Join(root, "go.mod"))
	if err != nil {
		return ""
	}
	for _, line := range strings.Split(string(b), "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "module ") {
			return strings.TrimSpace(strings.TrimPrefix(line, "module "))
		}
	}
	return ""
}

func extractContracts(src string) []string {
	cset := map[string]bool{}
	for _, m := range reSpineCall.FindAllStringSubmatch(src, -1) {
		cset["verb:"+m[1]] = true
	}
	for _, m := range reEventKind.FindAllStringSubmatch(src, -1) {
		k := m[1]
		if !strings.HasSuffix(k, ".go") && !strings.HasSuffix(k, ".js") && !strings.HasSuffix(k, ".md") && !strings.HasSuffix(k, ".json") && !strings.HasSuffix(k, ".html") && !strings.HasSuffix(k, ".css") {
			cset["evt:"+k] = true
		}
	}
	for _, m := range reHTTPPath.FindAllStringSubmatch(src, -1) {
		cset["http:"+m[1]] = true
	}
	for _, m := range reAssetRef.FindAllStringSubmatch(src, -1) {
		cset["asset:"+filepath.Base(m[1])] = true
	}
	for _, m := range reTemplateRef.FindAllStringSubmatch(src, -1) {
		cset["asset:"+filepath.Base(m[1])] = true
	}
	out := make([]string, 0, len(cset))
	for c := range cset {
		out = append(out, c)
	}
	sort.Strings(out)
	return out
}

func buildGraph(root string) (*Graph, error) {
	t0 := time.Now()
	mod := readGoModule(root)
	g := &Graph{
		Root:          root,
		Module:        mod,
		Files:         make(map[string]*FileNode),
		PkgImportBy:   make(map[string][]string),
		FileImports:   make(map[string][]string),
		FileImported:  make(map[string][]string),
		CallEdges:     make(map[string][]string),
		CallerEdges:   make(map[string][]string),
		ContractLinks: make(map[string][]string),
		TestMap:       make(map[string][]string),
		TestCallMap:   make(map[string][]string),
	}

	fset := token.NewFileSet()
	pkgFiles := make(map[string][]string)
	pkgTests := make(map[string][]string)
	// Language-scoped symbol tables to prevent cross-language false matches
	goSymFiles := make(map[string][]string)
	goShortSym := make(map[string][]string)
	jsShortSym := make(map[string][]string)
	contractToFiles := make(map[string][]string)
	baseToFiles := make(map[string][]string)

	err := filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			name := d.Name()
			if name == ".git" || name == "node_modules" || name == "dist" || name == "vendor" || name == ".wrangler" || name == ".next" {
				return filepath.SkipDir
			}
			return nil
		}
		rel, _ := filepath.Rel(root, path)
		rel = filepath.ToSlash(rel)
		ext := strings.ToLower(filepath.Ext(rel))
		switch ext {
		case ".go":
			g.GoFiles++
			srcBytes, err := os.ReadFile(path)
			if err != nil {
				return nil
			}
			src := string(srcBytes)
			af, err := parser.ParseFile(fset, path, srcBytes, 0)
			if err != nil {
				return nil
			}
			dir := filepath.ToSlash(filepath.Dir(rel))
			if dir == "." {
				dir = ""
			}
			pkgPath := mod
			if dir != "" {
				if mod != "" {
					pkgPath = mod + "/" + dir
				} else {
					pkgPath = dir
				}
			}
			isTest := strings.HasSuffix(rel, "_test.go")
			fn := &FileNode{
				Path:      rel,
				Lang:      "go",
				Package:   pkgPath,
				IsTest:    isTest,
				Lines:     strings.Count(src, "\n") + 1,
				Contracts: extractContracts(src),
			}
			if isTest {
				pkgTests[pkgPath] = append(pkgTests[pkgPath], rel)
			} else {
				pkgFiles[pkgPath] = append(pkgFiles[pkgPath], rel)
				baseToFiles[filepath.Base(rel)] = appendUnique(baseToFiles[filepath.Base(rel)], rel)
				for _, c := range fn.Contracts {
					contractToFiles[c] = appendUnique(contractToFiles[c], rel)
				}
			}
			importAlias := make(map[string]string)
			for _, imp := range af.Imports {
				ip := strings.Trim(imp.Path.Value, `"`)
				fn.Imports = append(fn.Imports, ip)
				alias := filepath.Base(ip)
				if imp.Name != nil && imp.Name.Name != "_" && imp.Name.Name != "." {
					alias = imp.Name.Name
				}
				importAlias[alias] = ip
				if mod != "" && (ip == mod || strings.HasPrefix(ip, mod+"/")) {
					g.PkgImportBy[ip] = append(g.PkgImportBy[ip], rel)
				}
			}
			callSet := make(map[string]bool)
			for _, decl := range af.Decls {
				switch d := decl.(type) {
				case *ast.FuncDecl:
					name := d.Name.Name
					recv := ""
					kind := "func"
					if d.Recv != nil && len(d.Recv.List) > 0 {
						kind = "method"
						recv = exprTypeName(d.Recv.List[0].Type)
					}
					sym := Symbol{
						Name:     name,
						Kind:     kind,
						Receiver: recv,
						File:     rel,
						Package:  pkgPath,
						Line:     fset.Position(d.Pos()).Line,
						Exported: ast.IsExported(name),
						Lang:     "go",
					}
					fnCalls := make(map[string]bool)
					if d.Body != nil {
						ast.Inspect(d.Body, func(n ast.Node) bool {
							ce, ok := n.(*ast.CallExpr)
							if !ok {
								return true
							}
							switch fun := ce.Fun.(type) {
							case *ast.Ident:
								if !goNoiseCalls[fun.Name] && len(fun.Name) > 2 {
									key := pkgPath + "." + fun.Name
									fnCalls[key] = true
									callSet[key] = true
								}
							case *ast.SelectorExpr:
								sel := fun.Sel.Name
								if goNoiseCalls[sel] || len(sel) <= 2 {
									return true
								}
								if id, ok := fun.X.(*ast.Ident); ok {
									if fullPkg, isImp := importAlias[id.Name]; isImp {
										key := fullPkg + "." + sel
										fnCalls[key] = true
										callSet[key] = true
										return true
									}
								}
								// Same-package method call or interface call
								fnCalls["pkg:"+pkgPath+"."+sel] = true
								callSet["pkg:"+pkgPath+"."+sel] = true
								fnCalls["*."+sel] = true
								callSet["*."+sel] = true
							}
							return true
						})
					}
					for c := range fnCalls {
						sym.Calls = append(sym.Calls, c)
					}
					sort.Strings(sym.Calls)
					g.Symbols = append(g.Symbols, sym)
					fn.Symbols = append(fn.Symbols, name)
					if !isTest {
						goSymFiles[pkgPath+"."+name] = appendUnique(goSymFiles[pkgPath+"."+name], rel)
						if len(name) > 3 && !goNoiseCalls[name] {
							goShortSym[name] = appendUnique(goShortSym[name], rel)
						}
					}
				case *ast.GenDecl:
					for _, spec := range d.Specs {
						if ts, ok := spec.(*ast.TypeSpec); ok {
							name := ts.Name.Name
							kind := "type"
							if _, isIface := ts.Type.(*ast.InterfaceType); isIface {
								kind = "interface"
							}
							g.Symbols = append(g.Symbols, Symbol{
								Name:     name,
								Kind:     kind,
								File:     rel,
								Package:  pkgPath,
								Line:     fset.Position(ts.Pos()).Line,
								Exported: ast.IsExported(name),
								Lang:     "go",
							})
							fn.Symbols = append(fn.Symbols, name)
							if !isTest {
								goSymFiles[pkgPath+"."+name] = appendUnique(goSymFiles[pkgPath+"."+name], rel)
								if len(name) > 3 {
									goShortSym[name] = appendUnique(goShortSym[name], rel)
								}
							}
						}
					}
				}
			}
			for c := range callSet {
				fn.Calls = append(fn.Calls, c)
			}
			sort.Strings(fn.Calls)
			g.Files[rel] = fn

		case ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx":
			g.JSFiles++
			srcBytes, err := os.ReadFile(path)
			if err != nil {
				return nil
			}
			src := string(srcBytes)
			dir := filepath.ToSlash(filepath.Dir(rel))
			isTest := strings.Contains(rel, ".test.") || strings.Contains(rel, ".spec.") || strings.HasPrefix(rel, "test/") || strings.Contains(rel, "/test/")
			fn := &FileNode{
				Path:      rel,
				Lang:      "js",
				Package:   dir,
				IsTest:    isTest,
				Lines:     strings.Count(src, "\n") + 1,
				Contracts: extractContracts(src),
			}
			if isTest {
				pkgTests[dir] = append(pkgTests[dir], rel)
			} else {
				pkgFiles[dir] = append(pkgFiles[dir], rel)
				baseToFiles[filepath.Base(rel)] = appendUnique(baseToFiles[filepath.Base(rel)], rel)
				contractToFiles["asset:"+filepath.Base(rel)] = appendUnique(contractToFiles["asset:"+filepath.Base(rel)], rel)
				for _, c := range fn.Contracts {
					contractToFiles[c] = appendUnique(contractToFiles[c], rel)
				}
			}
			for _, m := range reJSImportFrom.FindAllStringSubmatch(src, -1) {
				fn.Imports = appendUnique(fn.Imports, m[1])
			}
			for _, m := range reJSRequire.FindAllStringSubmatch(src, -1) {
				fn.Imports = appendUnique(fn.Imports, m[1])
			}
			addJSSym := func(name, kind string) {
				if len(name) <= 2 || jsKeywords[name] {
					return
				}
				g.Symbols = append(g.Symbols, Symbol{Name: name, Kind: kind, File: rel, Package: dir, Exported: true, Lang: "js"})
				fn.Symbols = appendUnique(fn.Symbols, name)
				if !isTest {
					jsShortSym[name] = appendUnique(jsShortSym[name], rel)
				}
			}
			for _, m := range reJSFunc.FindAllStringSubmatch(src, -1) {
				addJSSym(m[1], "func")
			}
			for _, m := range reJSConstFn.FindAllStringSubmatch(src, -1) {
				addJSSym(m[1], "func")
			}
			for _, m := range reJSClass.FindAllStringSubmatch(src, -1) {
				addJSSym(m[1], "class")
			}
			callSet := make(map[string]bool)
			for _, m := range reJSCall.FindAllStringSubmatch(src, -1) {
				name := m[1]
				if len(name) > 3 && !jsKeywords[name] {
					callSet["*."+name] = true
				}
			}
			for c := range callSet {
				fn.Calls = append(fn.Calls, c)
			}
			sort.Strings(fn.Calls)
			g.Files[rel] = fn

		case ".html", ".css":
			g.HTMLFiles++
			srcBytes, err := os.ReadFile(path)
			if err != nil {
				return nil
			}
			src := string(srcBytes)
			dir := filepath.ToSlash(filepath.Dir(rel))
			fn := &FileNode{
				Path:      rel,
				Lang:      strings.TrimPrefix(ext, "."),
				Package:   dir,
				IsTest:    false,
				Lines:     strings.Count(src, "\n") + 1,
				Contracts: extractContracts(src),
			}
			pkgFiles[dir] = append(pkgFiles[dir], rel)
			baseToFiles[filepath.Base(rel)] = appendUnique(baseToFiles[filepath.Base(rel)], rel)
			contractToFiles["asset:"+filepath.Base(rel)] = appendUnique(contractToFiles["asset:"+filepath.Base(rel)], rel)
			for _, c := range fn.Contracts {
				contractToFiles[c] = appendUnique(contractToFiles[c], rel)
			}
			g.Files[rel] = fn
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	// Resolve static edges (strictly language-scoped!)
	staticEdges := 0
	for path, fn := range g.Files {
		if fn.Lang == "go" {
			for _, imp := range fn.Imports {
				if targets, ok := pkgFiles[imp]; ok {
					for _, t := range targets {
						if t != path {
							g.FileImports[path] = appendUnique(g.FileImports[path], t)
							g.FileImported[t] = appendUnique(g.FileImported[t], path)
							staticEdges++
						}
					}
				}
			}
			for _, call := range fn.Calls {
				var targets []string
				if strings.HasPrefix(call, "pkg:") {
					targets = goSymFiles[strings.TrimPrefix(call, "pkg:")]
				} else if strings.HasPrefix(call, "*.") {
					name := strings.TrimPrefix(call, "*.")
					if t := goShortSym[name]; len(t) > 0 && len(t) <= 3 {
						targets = t
					}
				} else {
					targets = goSymFiles[call]
				}
				for _, t := range targets {
					if t != path {
						g.CallEdges[path] = appendUnique(g.CallEdges[path], t)
						g.CallerEdges[t] = appendUnique(g.CallerEdges[t], path)
						if fn.IsTest {
							g.TestCallMap[t] = appendUnique(g.TestCallMap[t], path)
						}
						staticEdges++
					}
				}
			}
		} else if fn.Lang == "js" {
			for _, imp := range fn.Imports {
				if strings.HasPrefix(imp, ".") {
					resolved := resolveJSImport(filepath.Dir(path), imp, g.Files)
					if resolved != "" && resolved != path {
						g.FileImports[path] = appendUnique(g.FileImports[path], resolved)
						g.FileImported[resolved] = appendUnique(g.FileImported[resolved], path)
						staticEdges++
					}
				}
			}
			for _, call := range fn.Calls {
				if strings.HasPrefix(call, "*.") {
					name := strings.TrimPrefix(call, "*.")
					if targets := jsShortSym[name]; len(targets) > 0 && len(targets) <= 3 {
						for _, t := range targets {
							if t != path {
								g.CallEdges[path] = appendUnique(g.CallEdges[path], t)
								g.CallerEdges[t] = appendUnique(g.CallerEdges[t], path)
								if fn.IsTest {
									g.TestCallMap[t] = appendUnique(g.TestCallMap[t], path)
								}
								staticEdges++
							}
						}
					}
				}
			}
		}
		// Direct test mapping: same-package tests + tests directly calling symbols of this file
		if !fn.IsTest {
			for _, tf := range pkgTests[fn.Package] {
				g.TestMap[path] = appendUnique(g.TestMap[path], tf)
			}
			for _, tf := range g.TestCallMap[path] {
				g.TestMap[path] = appendUnique(g.TestMap[path], tf)
			}
		}
	}

	// Resolve implicit contract edges (only specific contracts appearing in 2..12 files)
	contractEdges := 0
	for _, files := range contractToFiles {
		if len(files) < 2 || len(files) > 12 {
			continue
		}
		for i := 0; i < len(files); i++ {
			for j := i + 1; j < len(files); j++ {
				a, b := files[i], files[j]
				g.ContractLinks[a] = appendUnique(g.ContractLinks[a], b)
				g.ContractLinks[b] = appendUnique(g.ContractLinks[b], a)
				contractEdges += 2
			}
		}
	}

	g.FileCount = len(g.Files)
	g.SymbolCount = len(g.Symbols)
	g.StaticEdges = staticEdges
	g.ContractEdges = contractEdges
	g.BuildMs = float64(time.Since(t0).Microseconds()) / 1000.0
	return g, nil
}

func resolveJSImport(dir, imp string, files map[string]*FileNode) string {
	base := filepath.ToSlash(filepath.Clean(filepath.Join(dir, imp)))
	candidates := []string{base, base + ".js", base + ".mjs", base + ".ts", base + ".tsx", base + "/index.js", base + "/index.mjs", base + "/index.ts"}
	for _, c := range candidates {
		if _, ok := files[c]; ok {
			return c
		}
	}
	return ""
}

func exprTypeName(e ast.Expr) string {
	switch t := e.(type) {
	case *ast.StarExpr:
		return exprTypeName(t.X)
	case *ast.Ident:
		return t.Name
	case *ast.IndexExpr:
		return exprTypeName(t.X)
	}
	return ""
}

func appendUnique(s []string, v string) []string {
	for _, x := range s {
		if x == v {
			return s
		}
	}
	return append(s, v)
}

func (g *Graph) impact(seeds []string, limit int, withContracts bool) ImpactResult {
	t0 := time.Now()
	seedSet := make(map[string]bool)
	resolvedSeeds := []string{}
	for _, s := range seeds {
		s = filepath.ToSlash(strings.TrimSpace(s))
		if _, ok := g.Files[s]; ok {
			if !seedSet[s] {
				seedSet[s] = true
				resolvedSeeds = append(resolvedSeeds, s)
			}
			continue
		}
		for _, sym := range g.Symbols {
			if strings.EqualFold(sym.Name, s) || strings.HasSuffix(sym.Package+"."+sym.Name, s) {
				if !seedSet[sym.File] {
					seedSet[sym.File] = true
					resolvedSeeds = append(resolvedSeeds, sym.File)
				}
			}
		}
	}

	// Precompute package members & hub degree for IDF damping
	pkgMembers := make(map[string][]string)
	for p, fn := range g.Files {
		if !fn.IsTest {
			pkgMembers[fn.Package] = append(pkgMembers[fn.Package], p)
		}
	}
	idf := func(p string) float64 {
		deg := len(g.CallerEdges[p]) + len(g.FileImported[p])
		return 1.0 / math.Log2(float64(deg)+2.0)
	}

	combined := make(map[string]float64)
	combReasons := make(map[string][]string)
	callerScores := make(map[string]float64)
	callerReasons := make(map[string][]string)
	depScores := make(map[string]float64)
	depReasons := make(map[string][]string)
	contractScores := make(map[string]float64)
	contractReasons := make(map[string][]string)
	twoHopScores := make(map[string]float64)
	twoHopReasons := make(map[string][]string)
	testScores := make(map[string]float64)
	siblings := make(map[string]bool)

	addScore := func(m map[string]float64, rm map[string][]string, p string, delta float64, reason string) {
		m[p] += delta
		rm[p] = appendUnique(rm[p], reason)
		combined[p] += delta
		combReasons[p] = appendUnique(combReasons[p], reason)
	}

	for _, seed := range resolvedSeeds {
		fn := g.Files[seed]
		if fn == nil {
			continue
		}
		// Direct same-package siblings (weighted by call coupling first)
		for _, sib := range pkgMembers[fn.Package] {
			if !seedSet[sib] {
				siblings[sib] = true
				addScore(combined, combReasons, sib, 1.8, "same pkg "+filepath.Dir(seed))
			}
		}
		// Direct callers
		for _, c := range g.CallerEdges[seed] {
			if cf := g.Files[c]; cf != nil && cf.IsTest {
				testScores[c] += 4.0
				continue
			}
			if !seedSet[c] {
				w := 3.5 * (0.5 + idf(c))
				addScore(callerScores, callerReasons, c, w, "calls "+filepath.Base(seed))
			}
		}
		for _, imp := range g.FileImported[seed] {
			if cf := g.Files[imp]; cf != nil && cf.IsTest {
				testScores[imp] += 1.5
				continue
			}
			if !seedSet[imp] {
				w := 1.0 * idf(imp)
				addScore(callerScores, callerReasons, imp, w, "imports pkg "+filepath.Base(seed))
			}
		}
		// Direct dependencies
		for _, d := range g.CallEdges[seed] {
			if !seedSet[d] && (g.Files[d] == nil || !g.Files[d].IsTest) {
				w := 3.2 * (0.5 + idf(d))
				addScore(depScores, depReasons, d, w, "called by "+filepath.Base(seed))
			}
		}
		for _, d := range g.FileImports[seed] {
			if !seedSet[d] && (g.Files[d] == nil || !g.Files[d].IsTest) {
				w := 0.8 * idf(d)
				addScore(depScores, depReasons, d, w, "imported by "+filepath.Base(seed))
			}
		}
		// Implicit contract peers
		if withContracts {
			for _, cp := range g.ContractLinks[seed] {
				if !seedSet[cp] && (g.Files[cp] == nil || !g.Files[cp].IsTest) {
					addScore(contractScores, contractReasons, cp, 2.8, "shared contract with "+filepath.Base(seed))
				}
			}
		}
		// Direct tests
		for _, tf := range g.TestMap[seed] {
			testScores[tf] += 2.0
		}
		for _, tf := range g.TestCallMap[seed] {
			testScores[tf] += 3.0
		}
	}

	// Hub-damped 2-hop traversal (skip universal hubs with > 25 callers)
	hop1 := []string{}
	for f, sc := range combined {
		if sc >= 2.0 && len(g.CallerEdges[f]) <= 25 {
			hop1 = append(hop1, f)
		}
	}
	for _, f1 := range hop1 {
		for _, c2 := range g.CallerEdges[f1] {
			if cf := g.Files[c2]; cf != nil && cf.IsTest {
				testScores[c2] += 1.0
				continue
			}
			if !seedSet[c2] && callerScores[c2] == 0 && depScores[c2] == 0 {
				w := 1.2 * idf(c2)
				addScore(twoHopScores, twoHopReasons, c2, w, "2-hop via "+filepath.Base(f1))
			}
		}
	}

	rank := func(scores map[string]float64, reasons map[string][]string, lim int) []RankedFile {
		out := make([]RankedFile, 0, len(scores))
		for p, sc := range scores {
			out = append(out, RankedFile{Path: p, Score: math.Round(sc*100) / 100, Reasons: reasons[p]})
		}
		sort.Slice(out, func(i, j int) bool {
			if out[i].Score != out[j].Score {
				return out[i].Score > out[j].Score
			}
			return out[i].Path < out[j].Path
		})
		if lim > 0 && len(out) > lim {
			out = out[:lim]
		}
		return out
	}

	ranked := rank(combined, combReasons, limit)
	dc := rank(callerScores, callerReasons, 10)
	dd := rank(depScores, depReasons, 10)
	cp := rank(contractScores, contractReasons, 10)
	th := rank(twoHopScores, twoHopReasons, 10)

	// Rank tests by direct relevance
	type tpair struct {
		p string
		s float64
	}
	tp := make([]tpair, 0, len(testScores))
	for p, s := range testScores {
		tp = append(tp, tpair{p, s})
	}
	sort.Slice(tp, func(i, j int) bool {
		if tp[i].s != tp[j].s {
			return tp[i].s > tp[j].s
		}
		return tp[i].p < tp[j].p
	})
	testList := make([]string, 0, min(15, len(tp)))
	for _, x := range tp[:min(15, len(tp))] {
		testList = append(testList, x.p)
	}
	sibList := make([]string, 0, len(siblings))
	for s := range siblings {
		sibList = append(sibList, s)
	}
	sort.Strings(sibList)

	var b strings.Builder
	modeLabel := "static"
	if withContracts {
		modeLabel = "static+contracts"
	}
	fmt.Fprintf(&b, "CODEGRAPH IMPACT (%s) | seeds=%s\n", modeLabel, strings.Join(resolvedSeeds, ", "))
	topNames := []string{}
	for _, r := range ranked[:min(12, len(ranked))] {
		topNames = append(topNames, fmt.Sprintf("%s (%.1f)", r.Path, r.Score))
	}
	fmt.Fprintf(&b, "TOP_IMPACT (%d): %s\n", len(ranked), strings.Join(topNames, ", "))
	if len(testList) > 0 {
		fmt.Fprintf(&b, "TESTS (%d): %s\n", len(testList), strings.Join(testList[:min(8, len(testList))], ", "))
	}
	brief := b.String()

	return ImpactResult{
		Seeds:           resolvedSeeds,
		Mode:            modeLabel,
		QueryMs:         float64(time.Since(t0).Microseconds()) / 1000.0,
		Ranked:          ranked,
		DirectCallers:   dc,
		DirectDeps:      dd,
		ContractPeers:   cp,
		TwoHopImpact:    th,
		TestTargets:     testList,
		PackageSiblings: sibList,
		CompactBrief:    brief,
		BriefBytes:      len(brief),
	}
}

func main() {
	root := flag.String("root", ".", "Repository root")
	mode := flag.String("mode", "stats", "stats | dump | impact")
	seeds := flag.String("seeds", "", "Comma-separated seed files or symbols for impact mode")
	limit := flag.Int("limit", 20, "Max ranked files")
	contracts := flag.Bool("contracts", true, "Include implicit contract edges")
	outPath := flag.String("out", "", "Optional JSON output file")
	flag.Parse()

	g, err := buildGraph(*root)
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		os.Exit(1)
	}

	var payload any
	switch *mode {
	case "stats":
		payload = map[string]any{
			"root":           g.Root,
			"module":         g.Module,
			"build_ms":       g.BuildMs,
			"file_count":     g.FileCount,
			"go_files":       g.GoFiles,
			"js_files":       g.JSFiles,
			"html_files":     g.HTMLFiles,
			"symbol_count":   g.SymbolCount,
			"static_edges":   g.StaticEdges,
			"contract_edges": g.ContractEdges,
		}
	case "dump":
		payload = g
	case "impact":
		list := []string{}
		for _, s := range strings.Split(*seeds, ",") {
			if strings.TrimSpace(s) != "" {
				list = append(list, strings.TrimSpace(s))
			}
		}
		payload = g.impact(list, *limit, *contracts)
	default:
		fmt.Fprintf(os.Stderr, "unknown mode: %s\n", *mode)
		os.Exit(1)
	}

	enc, _ := json.MarshalIndent(payload, "", "  ")
	if *outPath != "" {
		if err := os.WriteFile(*outPath, enc, 0o644); err != nil {
			fmt.Fprintf(os.Stderr, "write error: %v\n", err)
			os.Exit(1)
		}
	} else {
		fmt.Println(string(enc))
	}
}
