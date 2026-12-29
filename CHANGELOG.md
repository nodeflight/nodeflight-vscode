# Changelog

## 0.1.0 (unreleased)

- Languages `nodeflight-kdl` and `nodeflight-netlist` with TextMate grammars and language configurations.
- Highlights the nodes `label` and `tag` of `.nfgraph` files with their names, as `block`.
- Highlights `.nfsym` files, and the names of the nodes `symbol` and `port`.
- Client of the language server `nflsp`, with the settings `nodeflight.server.path`, `nodeflight.server.args`, `nodeflight.catalog` and `nodeflight.target`, the command "NodeFlight: Restart language server" and a status bar item.
- Tasks that build a project with `nfbuild` and check it with `nfutil check`, the problem matcher `$nodeflight`, and the settings `nodeflight.build.path` and `nodeflight.util.path`.
- Command "NodeFlight: Open in NodeFlight GUI", which opens a `.nfproj` file in `nfgui`, with the setting `nodeflight.gui.path`. In a `.nfgraph` file, it shows the graph and the block at the cursor; in a `.nfnet` file, the graph and the block that the annotation `#@ origin` at the cursor names.
- Removes the `*.nfnodes` editor.
