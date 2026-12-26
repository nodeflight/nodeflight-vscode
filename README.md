# NodeFlight for VS Code

Registers the NodeFlight file kinds, highlights them and connects them to the language server `nflsp`. The extension does not include `nflsp`. Without it, highlighting still works.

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
| `.nfunits` | Units | `nodeflight-kdl` |
| `.nfboard` | Board metadata | `nodeflight-kdl` |
| `.nfperiph` | Peripheral types | `nodeflight-kdl` |
| `.nfchip` | Hardware description | `nodeflight-kdl` |
| `.nfnet` | Netlist | `nodeflight-netlist` |

## Highlighting

- `nodeflight-kdl`: node names, declared names, properties, strings, numbers, `#true` and `#false`, `//` comments, and references to blocks and inports in `from=`, `record` and `assert`. Constructs outside the KDL subset of NodeFlight are marked as invalid.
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
npm test          # needs neither VS Code nor nflsp
```

`npm run vscode:prepublish` builds the minified bundle. Packaging tools run it by themselves.

The copies of NodeFlight files in `test/fixtures/` serve as samples for the grammar tests.

## Licence

GPL-3.0-or-later, see [LICENSE.md](LICENSE.md).
