#!/bin/sh
# Usa o .NET SDK local (padrão: %LOCALAPPDATA%\Microsoft\dotnet). Sobrescreva com DOTNET_ROOT.
: "${DOTNET_ROOT:=${LOCALAPPDATA:-$HOME/AppData/Local}/Microsoft/dotnet}"
export DOTNET_ROOT DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1 DOTNET_MULTILEVEL_LOOKUP=0
exec "$DOTNET_ROOT/dotnet.exe" "$@"
