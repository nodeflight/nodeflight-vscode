# NodeFlight for VS Code

Registers the NodeFlight file kinds and highlights them. Diagnostics, completion and formatting come from the language server `nflsp`, which the extension does not include yet.

## File kinds

| Suffix | Content | Language |
| - | - | - |
| `.nfproj` | Project | `nodeflight-kdl` |
| `.nflib` | Library | `nodeflight-kdl` |
| `.nfgraph` | Graph | `nodeflight-kdl` |
| `.nfhw` | Hardware assignment | `nodeflight-kdl` |
| `.nfvars` | Tuning values | `nodeflight-kdl` |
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

## Running from a checkout

```sh
code --extensionDevelopmentPath=<absolute path of the checkout> <folder>
```

In the checkout itself, the launch configuration "Run Extension" does the same.

## Files with other suffixes

Netlists with the suffix `.nfll` and the KDL files of `nodeflight-fw` with the suffix `.kdl` need an association in the settings of the workspace:

```json
"files.associations": {
  "*.nfll": "nodeflight-netlist",
  "**/src/**/*.kdl": "nodeflight-kdl",
  "**/deployments/**/*.kdl": "nodeflight-kdl"
}
```

## Development

```sh
npm install
npm run compile   # typechecks the tests
npm run lint
npm test          # tokenizes with the grammars, needs no VS Code
```

The copies of NodeFlight files in `test/fixtures/` serve as samples for the grammar tests.

## Licence

GPL-3.0-or-later, see [LICENSE.md](LICENSE.md).
