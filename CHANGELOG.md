# Changelog

## 0.1.0 (unreleased)

- Languages `nodeflight-kdl` and `nodeflight-netlist` with TextMate grammars and language configurations.
- Highlights the nodes `label` and `tag` of `.nfgraph` files with their names, as `block`.
- Client of the language server `nflsp`, with the settings `nodeflight.server.path`, `nodeflight.server.args`, `nodeflight.catalog` and `nodeflight.target`, the command "NodeFlight: Restart language server" and a status bar item.
- Tasks that build a project with `nfbuild` and check it with `nfutil check`, the problem matcher `$nodeflight`, and the settings `nodeflight.build.path` and `nodeflight.util.path`.
- Command "NodeFlight: Open in NodeFlight GUI", which opens a `.nfproj` file in `nfgui`, with the setting `nodeflight.gui.path`.
- Removes the `*.nfnodes` editor.
