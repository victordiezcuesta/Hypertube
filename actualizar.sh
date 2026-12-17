#!/bin/bash

OUTPUT="notas-hypertube.txt"
SCRIPT_NAME="$(basename "$0")"

{
	echo "========================================"
	echo "ESTRUCTURA DEL PROYECTO"
	echo "========================================"
	echo

	tree -I "node_modules|notas-hypertube.txt|$SCRIPT_NAME"

	echo
	echo
	echo "========================================"
	echo "CONTENIDO DE LOS ARCHIVOS"
	echo "========================================"

	find . \
		-path "./backend/node_modules" -prune -o \
		-path "./frontend/node_modules" -prune -o \
		-path "./assets" -prune -o \
		-path "./.git" -prune -o \
		-type f \
		! -name "notas-hypertube.txt" \
		! -name "package-lock.json" \
		! -name "LICENSE" \
		! -name "AGENTS.md" \
		! -name "$SCRIPT_NAME" \
		! -name "subject.txt" \
		! -name "README.md" \
		! -name ".env" \
		! -path "./frontend/public/icons.svg" \
		! -path "./frontend/public/favicon.svg" \
		! -path "./frontend/src/assets/hero.png" \
		! -path "./frontend/src/assets/react.svg" \
		! -path "./frontend/src/assets/vite.svg" \
		-print |
	while read -r file; do

		echo
		echo "========================================"
		echo "ARCHIVO: $file"
		echo "========================================"
		echo

		cat "$file"

	done

} > "$OUTPUT"

echo "Archivo $OUTPUT generado correctamente."