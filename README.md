# NodeFlight for VS Code

Registers the NodeFlight file kinds, highlights them, connects them to the language server `nflsp`, offers tasks that build and check projects, and opens projects, graphs and blocks in the graph editor `nfgui`. The extension includes none of the programs `nflsp`, `nfbuild`, `nfutil` and `nfgui`. Highlighting works without them.

## File kinds

| Suffix | Content | Language |
| - | - | - |
| `.nfproj` | Project | `nodeflight-kdl` |
| `.nflib` | Library | `nodeflight-kdl` |
| `.nfgraph` | Graph | `nodeflight-kdl` |
| `.nfhw` | Hardware assignment | `nodeflight-kdl` |
| `.nfvars` | Values of variables | `nodeflight-kdl` |
| `.nfscen` | Simulation scenario | `nodeflight-kdl` |
| `.nfman` | Build manifest | `nodeflight-kdl` |
| `.nfcat` | Catalog | `nodeflight-kdl` |
| `.nfmod` | Module descriptions | `nodeflight-kdl` |
| `.nfsym` | Symbols of modules | `nodeflight-kdl` |
| `.nfunits` | Units | `nodeflight-kdl` |
| `.nfboard` | Board metadata | `nodeflight-kdl` |
| `.nfperiph` | Peripheral types | `nodeflight-kdl` |
| `.nfchip` | Hardware description | `nodeflight-kdl` |
| `.nfnet` | Netlist | `nodeflight-netlist` |

## Highlighting

- `nodeflight-kdl`: node names, declared names, properties, strings, numbers, `#true` and `#false`, `//` comments, and references to blocks and inports in `from=`, `record`, `stimulus` and `check`. Constructs outside the KDL subset of NodeFlight are marked as invalid.
- `nodeflight-netlist`: instruction words, `#` comment lines, `#@` annotations, links, `@` parameter references, numbers and quoted parts of words.

## Language server

`nflsp` provides:

- Diagnostics
- Inlay hints, such as the names of module arguments in netlists
- Hover
- Definition, references and highlights
- Completion
- Rename in project files
- Formatting of project and description files
- Semantic tokens and document symbols

The features differ between the file kinds. The documentation of `nflsp` in `nodeflight-tools` lists them.

### Installation

Build `nflsp` from the repository `nodeflight-tools`, which requires Rust:

```sh
cargo build --release -p nflsp
```

Then put `target/release/nflsp` into a directory on `PATH`, or set `nodeflight.server.path` to its absolute path.

### Settings

| Setting | Meaning |
| - | - |
| `nodeflight.server.path` | Absolute path of the language server, or name of a program on `PATH`. Empty: `nflsp` on `PATH` |
| `nodeflight.server.args` | Arguments of the language server |
| `nodeflight.catalog` | Catalog for files whose project names none: directory of an exported catalog, directory with description files, or description file. A relative path counts from the first workspace folder |
| `nodeflight.target` | Chip for description files, such as `stm32f722xe`, when no `board.nfboard` names it |

A change of `nodeflight.server.path` or `nodeflight.server.args` restarts the server. In an untrusted workspace, the workspace settings of these two have no effect; the user settings apply.

A relative path in `nodeflight.server.path` counts as missing.

### State and restart

The server starts with the first NodeFlight file that opens, and serves files on disk only. A status bar item shows its state while a NodeFlight file is active. A click on it offers a restart and the output channel "NodeFlight".

After a crash, the server restarts by itself, up to 3 times within 3 minutes. The command "NodeFlight: Restart language server" starts it again at any time, also after a failed start.

| Error | Cause |
| - | - |
| `[lsp error]: Missing nflsp binary, set nodeflight.server.path` | No executable file at the path of the setting, or no such program on `PATH` |
| `[lsp error]: Cannot start nflsp` | The program ends or fails before the connection is complete. The output channel has the details |
| `[lsp error]: Repeated crashes of nflsp, automatic restart disabled` | Fourth crash within 3 minutes |

## Tasks

The extension offers two tasks for each `.nfproj` file of the workspace. "Tasks: Run Task" lists them under "NodeFlight".

| Task type | Task | Process, in the directory of the project file |
| - | - | - |
| `nfbuild` | `build <project>` | `nfbuild --out <out> -- <project file>` |
| `nfcheck` | `check <project>` | `nfutil check -- <project file>` |

The programs run without a shell. No task runs in an untrusted workspace.

A task in `tasks.json` sets its own values:

```json
{
  "type": "nfbuild",
  "label": "build bench",
  "project": "bench/bench.nfproj",
  "out": "${workspaceFolder}/card/ext/nf",
  "problemMatcher": "$nodeflight",
  "group": "build"
}
```

| Property | Task types | Meaning |
| - | - | - |
| `project` | both | Project file. A relative path counts from the workspace folder |
| `out` | `nfbuild` | Output directory. A relative path counts from the directory of the project file. Default: `build`, or `build-<name>` for `<name>.nfproj` beside other project files |

`nfbuild` writes into a missing or empty directory only, and its parent directory exists. Before the build, the task removes the files of an output directory that holds `main.nfman`, `.nfnet` files and nothing else. A project with errors therefore leaves no output. Any other directory with files stays as it is, and `nfbuild` reports it.

### Problems

The problem matcher `$nodeflight` adds the diagnostics of both tasks to the Problems view, with the source `nodeflight`. The tools print paths relative to the directory of the project file, and the tasks show them as absolute paths. Errors without a position, such as `[output error]`, appear in the terminal only.

While `nflsp` runs, a finding appears twice, from `nflsp` and from the last task. The findings of a task stay until the next task, and a task replaces the findings of every earlier one.

| Setting | Meaning |
| - | - |
| `nodeflight.build.path` | Absolute path of `nfbuild`, or name of a program on `PATH`. Empty: `nfbuild` on `PATH` |
| `nodeflight.util.path` | Absolute path of `nfutil`, or name of a program on `PATH`. Empty: `nfutil` on `PATH` |

In an untrusted workspace, the workspace settings of these two have no effect. A missing program ends the task with `[task error]: Missing nfbuild binary, set nodeflight.build.path`, or the same for `nfutil`.

## Graph editor

The command "NodeFlight: Open in NodeFlight GUI" starts `nfgui` for a file on disk:

| Place | File | Suffixes |
| - | - | - |
| Command palette | File of the active editor | `.nfproj`, `.nfgraph`, `.nfnet` |
| Context menu of the editor | File of the editor | `.nfproj`, `.nfgraph`, `.nfnet` |
| Context menu of the explorer | Clicked file | `.nfproj`, `.nfgraph` |

The file and the cursor give what `nfgui` shows:

| File | Cursor | Shown |
| - | - | - |
| `.nfproj` | Anywhere | Project |
| `.nfgraph` | In a block, from `block` to its `}` | Graph with the block selected |
| `.nfgraph` | Elsewhere, or command from the explorer | Graph |
| `.nfnet` | At `#@ origin <file> block=<block>` | Graph with the block selected, as the instance of the annotation |
| `.nfnet` | At `#@ origin <file> param=<param>` | Graph, as the instance of the annotation |
| `.nfnet` | Elsewhere, also at `#@ origin <file> peripheral=<tag>` | Project |

An annotation also applies to the other annotations below it, and to the line `mod`, `var` or `per` directly below them. A malformed annotation opens the project alone, and so does a graph whose path relative to the project is no valid project path, such as one with a space or on another drive. In a graph with a syntax error before the end of the block, the command opens the graph without the block.

### Project of a graph or netlist

- The project is the `.nfproj` file in the nearest directory, from the one of the file upwards, that has any. The search ends at the workspace folder of the file. For a file outside of the workspace, it ends at the root of the file system.
- Without one there, every `.nfproj` file of the workspace is a candidate.
- With several candidates, a list asks for the project. A netlist in the directory `build-<name>` beside `<name>.nfproj` belongs to that project, without a question.

### Process

`nfgui` runs without a shell, in the directory of the project file, and keeps running after VS Code closes. For a project that another `nfgui` has open, the started one asks that editor to come to the front and to show the graph and the block, and ends.

`nfgui` reads the saved files. The command saves nothing and does not ask: unsaved changes in VS Code are not in the editor until they are saved. The cursor counts in the unsaved text, so `nfgui` does not find a block that is not saved yet.

| Setting | Meaning |
| - | - |
| `nodeflight.gui.path` | Absolute path of `nfgui`, or name of a program on `PATH`. Empty: `nfgui` on `PATH` |

In an untrusted workspace, the command is available, and the workspace setting has no effect; the user setting applies.

| Error | Cause |
| - | - |
| `[gui error]: Missing nfgui binary, set nodeflight.gui.path` | No executable file at the path of the setting, or no such program on `PATH` |
| `[gui error]: Cannot start nfgui: <detail>` | The system cannot execute the program |
| `[gui error]: Missing project file` | No project for the graph or netlist, or the command ran, for example from a key binding, without a file of these kinds on disk |

A failure of `nfgui` after its start is not reported in VS Code. `nfgui` itself reports a graph, an instance or a block that the project does not have.

## Running from a checkout

```sh
npm install
npm run compile
```

```sh
code --extensionDevelopmentPath=<absolute path of the checkout> <folder>
```

In the checkout itself, the launch configuration "Run Extension" compiles the extension and does the same.

## Development

```sh
npm install
npm run compile   # typechecks src/ and test/, builds dist/extension.cjs with a source map
npm run lint
npm test          # needs neither VS Code nor the NodeFlight programs
```

`npm run vscode:prepublish` builds the minified bundle. Packaging tools run it by themselves.

The copies of NodeFlight files in `test/fixtures/` serve as samples for the grammar tests; those in `test/fixtures/syntax/` are written by hand. `test/fixtures-output/` holds output of `nfbuild` and `nfutil check` as samples for the problem matcher.

## Licence

GPL-3.0-or-later, see [LICENSE.md](LICENSE.md).
