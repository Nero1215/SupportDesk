param([string]$MongoExecutable = 'mongod')
$ErrorActionPreference = 'Stop'
$taskProjectRoot = Split-Path -Parent $PSScriptRoot
$taskDatabasePath = Join-Path $taskProjectRoot 'data/mongo'
New-Item -ItemType Directory -Path $taskDatabasePath -Force | Out-Null
& $MongoExecutable --dbpath $taskDatabasePath --port 27028 --bind_ip 127.0.0.1
