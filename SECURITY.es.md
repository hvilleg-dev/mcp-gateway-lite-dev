# Seguridad

[English](SECURITY.md) · **Español**

Reporta los problemas de seguridad en privado mediante los [avisos de seguridad de GitHub](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/security/advisories/new), no en issues públicos. Incluye el comando que ejecutaste, el servidor MCP que estaba detrás de la puerta de enlace, tu sistema operativo y tu versión de Node.js.

Cuenta como problema de seguridad cualquier forma de hacer pasar una herramienta que escribe en modo `read-only` o `no-destructive`, o de cambiar el registro de auditoría sin que `verify` lo note.

## Qué protege y qué no

- Bloquea `tools/call` de las herramientas que la política no permite y las oculta de `tools/list`.
- Guarda los argumentos de las herramientas solo como un hash SHA-256 en el registro.
- Confía en las anotaciones que escribe el autor del servidor. Un servidor que marca como de solo lectura una herramienta que escribe no se detiene: con servidores en los que no confías, usa `--allow`.
- Protege contra errores de un agente; no es un entorno aislado. El servidor sigue funcionando con tus permisos.
