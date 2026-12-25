# What MagsHelper needs to run, for this project only (not installed system-wide).
# ./run.sh uses this by itself. For a shell with these tools: nix-shell
{ pkgs ? import <nixpkgs> { } }:

pkgs.mkShell {
  packages = [
    pkgs.nodejs
    pkgs.rsync # for server/deploy.sh
    (pkgs.python3.withPackages (ps: with ps; [
      fastapi
      uvicorn
      rapidfuzz
      beautifulsoup4
      httptools
      uvloop
      watchfiles
      websockets
      python-dotenv
      pyyaml
    ]))
  ];
}
