# What the engine is built from. patches/ belongs to exactly these versions.
DARKLINE_TAG=v1.9.14
# Newer than the one in Darkline's Cargo.toml: without a GPU, that one draws the whole page anew at every scroll (#29).
# Back to Darkline's once that has rune#13678 and rune#13839.
RUNE_REV=6bbfd68c5b7ea41e1041bd488ca9d8e518963f06
RUST_VERSION=1.99.1
WASM_BINDGEN_VERSION=0.2.130
