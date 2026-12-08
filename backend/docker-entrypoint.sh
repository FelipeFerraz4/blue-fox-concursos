#!/bin/sh
# Inicialização do container do backend: aplica só migrations versionadas e sobe a API.
# Nunca usa "prisma db push" (pode perder dados).
set -e
npx prisma migrate deploy
exec node dist/main.js
