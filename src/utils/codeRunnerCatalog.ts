// Verified multi-language runner catalog for Scholar Code (VS Code for Web).
// Client-side sandboxed execution runs instantly offline; compiled/server languages
// execute via /api/code/run (backed by Compiler Explorer sandbox).

export type ExecutionBackend = 'browser-js' | 'browser-html' | 'browser-md' | 'browser-json' | 'scholarscript' | 'quanta' | 'godbolt';

export interface CodeRuntimeSpec {
  id: string;
  label: string;
  monacoLanguage: string;
  extensions: string[];
  defaultFilename: string;
  backend: ExecutionBackend;
  godboltCompilerId?: string;
  badge: string;
  starterCode: string;
}

export const CODE_RUNTIMES: CodeRuntimeSpec[] = [
  {
    id: 'python',
    label: 'Python 3.12',
    monacoLanguage: 'python',
    extensions: ['.py'],
    defaultFilename: 'main.py',
    backend: 'godbolt',
    godboltCompilerId: 'python312',
    badge: '3.12',
    starterCode: `# Python 3.12 — runs live in sandbox\ndef fib(n):\n    a, b = 0, 1\n    out = []\n    for _ in range(n):\n        out.append(a)\n        a, b = b, a + b\n    return out\n\nprint("Fibonacci(10):", fib(10))\n`,
  },
  {
    id: 'javascript',
    label: 'JavaScript (ES2024)',
    monacoLanguage: 'javascript',
    extensions: ['.js', '.mjs', '.cjs', '.jsx'],
    defaultFilename: 'app.js',
    backend: 'browser-js',
    badge: 'Offline',
    starterCode: `// Runs instantaneously offline inside sandboxed iframe\nconst scores = [88, 92, 79, 95, 91];\nconst avg = scores.reduce((a, b) => a + b, 0) / scores.length;\nconsole.log("Scores:", scores);\nconsole.log("Average:", avg.toFixed(1) + "%");\n`,
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    monacoLanguage: 'typescript',
    extensions: ['.ts', '.tsx'],
    defaultFilename: 'index.ts',
    backend: 'browser-js',
    badge: 'Offline',
    starterCode: `// TypeScript runs offline (types stripped automatically)\ninterface Student { name: string; score: number; }\nconst list: Student[] = [\n  { name: "Ayesha", score: 94 },\n  { name: "Bilal", score: 87 },\n];\nfor (const s of list) {\n  console.log(\`\${s.name}: \${s.score}%\`);\n}\n`,
  },
  {
    id: 'html',
    label: 'HTML / CSS / JS',
    monacoLanguage: 'html',
    extensions: ['.html', '.htm'],
    defaultFilename: 'index.html',
    backend: 'browser-html',
    badge: 'Live Preview',
    starterCode: `<!doctype html>\n<html>\n<head>\n  <style>\n    body { font-family: system-ui; background: #0f172a; color: #f8fafc; display: grid; place-items: center; height: 100vh; margin: 0; }\n    button { background: #38bdf8; color: #020617; border: 0; padding: 10px 18px; border-radius: 8px; font-weight: 700; cursor: pointer; }\n  </style>\n</head>\n<body>\n  <div style="text-align:center">\n    <h1>Hello Scholar Code!</h1>\n    <button onclick="document.getElementById('c').textContent++">Clicks: <span id="c">0</span></button>\n  </div>\n</body>\n</html>\n`,
  },
  {
    id: 'cpp',
    label: 'C++ (GCC 14.1)',
    monacoLanguage: 'cpp',
    extensions: ['.cpp', '.cc', '.cxx', '.hpp'],
    defaultFilename: 'main.cpp',
    backend: 'godbolt',
    godboltCompilerId: 'g141',
    badge: 'GCC 14',
    starterCode: `#include <iostream>\n#include <vector>\n\nint main() {\n    std::vector<int> nums = {2, 4, 6, 8, 10};\n    int sum = 0;\n    for (int n : nums) sum += n;\n    std::cout << "Sum = " << sum << std::endl;\n    return 0;\n}\n`,
  },
  {
    id: 'c',
    label: 'C (GCC 14.1)',
    monacoLanguage: 'c',
    extensions: ['.c', '.h'],
    defaultFilename: 'main.c',
    backend: 'godbolt',
    godboltCompilerId: 'cg141',
    badge: 'GCC 14',
    starterCode: `#include <stdio.h>\n\nint main(void) {\n    int a = 14, b = 28;\n    printf("%d + %d = %d\\n", a, b, a + b);\n    return 0;\n}\n`,
  },
  {
    id: 'rust',
    label: 'Rust 1.89',
    monacoLanguage: 'rust',
    extensions: ['.rs'],
    defaultFilename: 'main.rs',
    backend: 'godbolt',
    godboltCompilerId: 'r1890',
    badge: '1.89',
    starterCode: `fn main() {\n    let items = [1, 2, 3, 4, 5];\n    let squares: Vec<i32> = items.iter().map(|x| x * x).collect();\n    println!("Squares: {:?}", squares);\n}\n`,
  },
  {
    id: 'go',
    label: 'Go 1.26',
    monacoLanguage: 'go',
    extensions: ['.go'],
    defaultFilename: 'main.go',
    backend: 'godbolt',
    godboltCompilerId: 'gl1260',
    badge: '1.26',
    starterCode: `package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("Hello from Go inside Scholar Code!")\n}\n`,
  },
  {
    id: 'java',
    label: 'Java 21',
    monacoLanguage: 'java',
    extensions: ['.java'],
    defaultFilename: 'Main.java',
    backend: 'godbolt',
    godboltCompilerId: 'java2100',
    badge: 'JDK 21',
    starterCode: `class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello from Java 21!");\n    }\n}\n`,
  },
  {
    id: 'kotlin',
    label: 'Kotlin 2.5',
    monacoLanguage: 'kotlin',
    extensions: ['.kt', '.kts'],
    defaultFilename: 'main.kt',
    backend: 'godbolt',
    godboltCompilerId: 'kotlinc2500',
    badge: '2.5',
    starterCode: `fun main() {\n    val items = listOf("Physics", "Math", "CS")\n    println("Subjects: \${items.joinToString()}")\n}\n`,
  },
  {
    id: 'swift',
    label: 'Swift 6.0',
    monacoLanguage: 'swift',
    extensions: ['.swift'],
    defaultFilename: 'main.swift',
    backend: 'godbolt',
    godboltCompilerId: 'swift603',
    badge: '6.0',
    starterCode: `let nums = [10, 20, 30]\nprint("Total:", nums.reduce(0, +))\n`,
  },
  {
    id: 'csharp',
    label: 'C# (.NET 10)',
    monacoLanguage: 'csharp',
    extensions: ['.cs'],
    defaultFilename: 'Program.cs',
    backend: 'godbolt',
    godboltCompilerId: 'dotnet100csharpcoreclr',
    badge: '.NET 10',
    starterCode: `using System;\nclass Program {\n    static void Main() {\n        Console.WriteLine("Hello from C# .NET 10!");\n    }\n}\n`,
  },
  {
    id: 'ruby',
    label: 'Ruby 3.4',
    monacoLanguage: 'ruby',
    extensions: ['.rb'],
    defaultFilename: 'main.rb',
    backend: 'godbolt',
    godboltCompilerId: 'ruby347',
    badge: '3.4',
    starterCode: `puts "Squares: #{(1..6).map { |n| n * n }.join(', ')}"\n`,
  },
  {
    id: 'haskell',
    label: 'Haskell (GHC 9.8)',
    monacoLanguage: 'plaintext',
    extensions: ['.hs'],
    defaultFilename: 'main.hs',
    backend: 'godbolt',
    godboltCompilerId: 'ghc984',
    badge: 'GHC 9.8',
    starterCode: `main :: IO ()\nmain = print [x * x | x <- [1..6]]\n`,
  },
  {
    id: 'zig',
    label: 'Zig 0.14',
    monacoLanguage: 'plaintext',
    extensions: ['.zig'],
    defaultFilename: 'main.zig',
    backend: 'godbolt',
    godboltCompilerId: 'z0141',
    badge: '0.14',
    starterCode: `const std = @import("std");\npub fn main() !void {\n    std.debug.print("Hello from Zig 0.14!\\n", .{});\n}\n`,
  },
  {
    id: 'dart',
    label: 'Dart 3.9',
    monacoLanguage: 'dart',
    extensions: ['.dart'],
    defaultFilename: 'main.dart',
    backend: 'godbolt',
    godboltCompilerId: 'dart394',
    badge: '3.9',
    starterCode: `void main() {\n  print('Hello from Dart 3.9!');\n}\n`,
  },
  {
    id: 'lua',
    label: 'Lua 5.4',
    monacoLanguage: 'lua',
    extensions: ['.lua'],
    defaultFilename: 'main.lua',
    backend: 'godbolt',
    godboltCompilerId: 'lua547',
    badge: '5.4',
    starterCode: `for i = 1, 5 do\n  print("Step", i, "->", i * i)\nend\n`,
  },
  {
    id: 'perl',
    label: 'Perl 5.44',
    monacoLanguage: 'perl',
    extensions: ['.pl'],
    defaultFilename: 'main.pl',
    backend: 'godbolt',
    godboltCompilerId: 'perl5440',
    badge: '5.44',
    starterCode: `my @nums = (1..5);\nprint "Sum: ", eval(join("+", @nums)), "\\n";\n`,
  },
  {
    id: 'scala',
    label: 'Scala 3.9',
    monacoLanguage: 'scala',
    extensions: ['.scala'],
    defaultFilename: 'main.scala',
    backend: 'godbolt',
    godboltCompilerId: 'scalac390',
    badge: '3.9',
    starterCode: `@main def hello(): Unit =\n  println("Hello from Scala 3!")\n`,
  },
  {
    id: 'julia',
    label: 'Julia 1.10',
    monacoLanguage: 'julia',
    extensions: ['.jl'],
    defaultFilename: 'main.jl',
    backend: 'godbolt',
    godboltCompilerId: 'julia_1_10_0',
    badge: '1.10',
    starterCode: `println("Primes demo: ", [x^2 for x in 1:6])\n`,
  },
  {
    id: 'ocaml',
    label: 'OCaml 5.5',
    monacoLanguage: 'plaintext',
    extensions: ['.ml'],
    defaultFilename: 'main.ml',
    backend: 'godbolt',
    godboltCompilerId: 'ocaml5502',
    badge: '5.5',
    starterCode: `let () = print_endline "Hello from OCaml 5.5!"\n`,
  },
  {
    id: 'fortran',
    label: 'Fortran 14.3',
    monacoLanguage: 'plaintext',
    extensions: ['.f90', '.f95', '.for'],
    defaultFilename: 'main.f90',
    backend: 'godbolt',
    godboltCompilerId: 'gfortran143',
    badge: 'GFortran',
    starterCode: `program hello\n  print *, "Hello from Fortran!"\nend program hello\n`,
  },
  {
    id: 'pascal',
    label: 'Pascal (FPC 3.2)',
    monacoLanguage: 'pascal',
    extensions: ['.pas'],
    defaultFilename: 'main.pas',
    backend: 'godbolt',
    godboltCompilerId: 'fpc322',
    badge: 'FPC 3.2',
    starterCode: `program Hello;\nbegin\n  writeln('Hello from Pascal!');\nend.\n`,
  },
  {
    id: 'nim',
    label: 'Nim 2.4',
    monacoLanguage: 'plaintext',
    extensions: ['.nim'],
    defaultFilename: 'main.nim',
    backend: 'godbolt',
    godboltCompilerId: 'nim242',
    badge: '2.4',
    starterCode: `echo "Hello from Nim 2.4!"\n`,
  },
  {
    id: 'racket',
    label: 'Racket 8.6',
    monacoLanguage: 'scheme',
    extensions: ['.rkt'],
    defaultFilename: 'main.rkt',
    backend: 'godbolt',
    godboltCompilerId: 'racket86',
    badge: '8.6',
    starterCode: `#lang racket\n(displayln (map (lambda (x) (* x x)) '(1 2 3 4 5)))\n`,
  },
  {
    id: 'ada',
    label: 'Ada (GNAT 14)',
    monacoLanguage: 'plaintext',
    extensions: ['.adb'],
    defaultFilename: 'main.adb',
    backend: 'godbolt',
    godboltCompilerId: 'gnat143',
    badge: 'GNAT 14',
    starterCode: `with Ada.Text_IO; use Ada.Text_IO;\nprocedure Main is\nbegin\n   Put_Line ("Hello from Ada!");\nend Main;\n`,
  },
  {
    id: 'crystal',
    label: 'Crystal 1.9',
    monacoLanguage: 'ruby',
    extensions: ['.cr'],
    defaultFilename: 'main.cr',
    backend: 'godbolt',
    godboltCompilerId: 'crystal192',
    badge: '1.9',
    starterCode: `puts "Hello from Crystal!"\n`,
  },
  {
    id: 'd',
    label: 'D (DMD 2.112)',
    monacoLanguage: 'plaintext',
    extensions: ['.d'],
    defaultFilename: 'main.d',
    backend: 'godbolt',
    godboltCompilerId: 'dmd21120',
    badge: 'DMD',
    starterCode: `import std.stdio;\nvoid main() {\n    writeln("Hello from D!");\n}\n`,
  },
  {
    id: 'cobol',
    label: 'COBOL (GnuCOBOL 3.2)',
    monacoLanguage: 'plaintext',
    extensions: ['.cob', '.cbl'],
    defaultFilename: 'main.cob',
    backend: 'godbolt',
    godboltCompilerId: 'gnucobol32',
    badge: 'COBOL',
    starterCode: `       IDENTIFICATION DIVISION.\n       PROGRAM-ID. HELLO.\n       PROCEDURE DIVISION.\n           DISPLAY "Hello from COBOL!".\n           STOP RUN.\n`,
  },
  {
    id: 'scholarscript',
    label: 'ScholarScript (.ss)',
    monacoLanguage: 'javascript',
    extensions: ['.ss'],
    defaultFilename: 'hello_app.ss',
    backend: 'scholarscript',
    badge: 'Offline',
    starterCode: `ui.title("Hello ScholarScript")\nui.text("Offline Scholar OS mini-app!")\n`,
  },
  {
    id: 'quanta',
    label: 'Quanta (.qnt)',
    monacoLanguage: 'python',
    extensions: ['.qnt'],
    defaultFilename: 'kinematics.qnt',
    backend: 'quanta',
    badge: 'Offline',
    starterCode: `bind v = 20 @ m / 4 @ s\nemit("Velocity = {v}")\n`,
  },
  {
    id: 'markdown',
    label: 'Markdown',
    monacoLanguage: 'markdown',
    extensions: ['.md', '.markdown'],
    defaultFilename: 'README.md',
    backend: 'browser-md',
    badge: 'Preview',
    starterCode: `# Study Notes\n\n- Bullet one\n- Bullet two\n\n**Tip**: Click Run to preview rendered markdown.\n`,
  },
  {
    id: 'json',
    label: 'JSON Validator',
    monacoLanguage: 'json',
    extensions: ['.json'],
    defaultFilename: 'data.json',
    backend: 'browser-json',
    badge: 'Offline',
    starterCode: `{\n  "project": "Scholar OS",\n  "languages": 30,\n  "offline": true\n}\n`,
  },
];

export function findRuntimeByFilename(filename: string): CodeRuntimeSpec | undefined {
  const lower = filename.trim().toLowerCase();
  return CODE_RUNTIMES.find((r) => r.extensions.some((ext) => lower.endsWith(ext)));
}

export function getMonacoLanguageForPath(filename: string): string {
  const found = findRuntimeByFilename(filename);
  if (found) return found.monacoLanguage;
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.xml') || lower.endsWith('.svg')) return 'xml';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.sh') || lower.endsWith('.bash')) return 'shell';
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'yaml';
  if (lower.endsWith('.toml')) return 'ini';
  return 'plaintext';
}

// Fast, zero-dependency TypeScript type stripper for instant offline JS sandbox runs.
export function stripBasicTypeScript(source: string): string {
  return source
    .replace(/^\s*(export\s+)?interface\s+\w+[^{]*\{[^}]*\}\s*$/gm, '')
    .replace(/^\s*(export\s+)?type\s+\w+\s*=[^;]+;\s*$/gm, '')
    .replace(/(\b(?:const|let|var)\s+\w+)\s*:\s*[^=;\n]+(?=\s*=)/g, '$1')
    .replace(/(\b(?:function\s+\w+|\))\s*):\s*[\w\[\]<>|\s&]+(?=\s*\{)/g, '$1')
    .replace(/\(([^)]*)\)/g, (full, inner: string) => {
      if (!inner.includes(':')) return full;
      const cleaned = inner
        .split(',')
        .map((p) => p.replace(/:\s*[^=,]+(?=$|=)/, ''))
        .join(',');
      return `(${cleaned})`;
    })
    .replace(/\s+as\s+[A-Z][\w<>[\]]*/g, '');
}
