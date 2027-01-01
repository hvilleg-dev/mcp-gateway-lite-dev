# 🛡️ mcp-gateway-lite-dev

> **Haz que cualquier servidor MCP sea de solo lectura.** Un proxy stdio pequeño que bloquea las herramientas que escriben usando las anotaciones de herramientas de MCP, y guarda un registro de auditoría encadenado con hashes.

[English](README.md) · **Español**

[![CI](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/actions/workflows/ci.yml/badge.svg)](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/actions/workflows/ci.yml)
[![CodeQL](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/actions/workflows/codeql.yml/badge.svg)](https://github.com/hvilleg-dev/mcp-gateway-lite-dev/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.0.0-green.svg)](https://nodejs.org/)
![Dependencies: 0](https://img.shields.io/badge/dependencies-0-brightgreen.svg)

Quieres que tu agente *mire* tus archivos, tu base de datos o tu clúster a través de un servidor MCP, pero que no cambie nada. Muchos servidores mezclan herramientas de lectura y de escritura, y pocos tienen un interruptor de solo lectura. `mcp-gateway-lite-dev` se pone entre el cliente (Claude Desktop, Claude Code, Cursor o cualquier cliente MCP) y el servidor, y solo deja pasar las herramientas que permites.

```
Cliente MCP  ⇄  mcp-gateway-lite-dev  ⇄  cualquier servidor MCP (stdio)
                  │ revisa cada tools/call
                  └─ audit.jsonl (encadenado con hashes)
```

![mcp-gateway-lite-dev en modo de solo lectura: el agente ve 2 de 5 herramientas, write_file se bloquea y la cadena de auditoría se verifica](docs/assets/demo.svg)

<sub>Salida real contra el servidor de prueba de `tests/fixtures`: de sus 5 herramientas, solo las 2 marcadas como de solo lectura llegan al agente.</sub>

## ⚡ Inicio rápido

No hace falta instalar nada. Pon la puerta de enlace delante del comando del servidor, después de `--`:

```bash
npx -y github:hvilleg-dev/mcp-gateway-lite-dev --audit audit.jsonl -- \
  npx -y @modelcontextprotocol/server-filesystem ./docs
```

> La versión de npm (1.0.0) es la biblioteca antigua y no tiene comando. Hasta la próxima versión en npm, ejecútala desde GitHub como arriba.

### Claude Desktop / Claude Code

Envuelve el servidor que ya usas. Antes:

```json
{ "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem", "/ruta/a/docs"] }
```

Después:

```json
{
  "mcpServers": {
    "docs-solo-lectura": {
      "command": "npx",
      "args": [
        "-y", "github:hvilleg-dev/mcp-gateway-lite-dev",
        "--audit", "/ruta/a/audit.jsonl",
        "--",
        "npx", "-y", "@modelcontextprotocol/server-filesystem", "/ruta/a/docs"
      ]
    }
  }
}
```

Con el servidor oficial de archivos, el agente ve `read_text_file`, `list_directory`, `search_files` y las demás herramientas de lectura, mientras que `write_file`, `edit_file`, `move_file` y `create_directory` quedan ocultas y bloqueadas.

## 🔒 Cómo se juzga cada herramienta

Los servidores MCP pueden describir cada herramienta con [anotaciones](https://modelcontextprotocol.io/specification/2025-06-18/server/tools#tool-annotations). La puerta de enlace las lee de `tools/list`:

| Modo (`--mode`) | Deja pasar | Bloquea |
|---|---|---|
| `read-only` (por defecto) | herramientas con `readOnlyHint: true` | todo lo demás, incluidas las herramientas sin anotaciones |
| `no-destructive` | lo anterior, más las herramientas con `destructiveHint: false` (agregan, nunca borran ni sobrescriben) | las que pueden destruir datos y las que no tienen anotaciones |
| `off` | todo | nada (solo auditoría) |

Después, tus propias listas ganan sobre el modo:

- `--allow nombre` deja pasar una herramienta de todos modos (útil con servidores que no anotan sus herramientas). Separadas por comas, `*` funciona: `--allow "get_*,search"`.
- `--deny nombre` siempre bloquea una herramienta, aunque sea de solo lectura. `--deny` gana sobre `--allow`.

Las anotaciones son indicaciones que escribe el autor del servidor. Esta puerta de enlace confía en ellas, así que úsala solo con servidores en los que confías para etiquetar bien sus herramientas, o lista tú mismo las herramientas con `--allow`.

Cuando se bloquea una llamada, el servidor nunca la ve. El cliente recibe un error de herramienta normal (`isError: true`) que explica por qué, para que el agente siga adelante. Las herramientas bloqueadas también se quitan de `tools/list`, así que la mayoría de los agentes ni siquiera las intentan (`--show-blocked` las mantiene visibles).

## 📜 Registro de auditoría

`--audit archivo.jsonl` agrega una línea por cada llamada a una herramienta:

```json
{"ts":"2026-12-23T05:10:07.311Z","tool":"write_file","status":"DENIED","reason":"read-only mode blocks tools that may write","prev":"68d0…","argsHash":"9f1c…","hash":"c2a7…"}
```

- `status`: `SUCCESS`, `ERROR` (el servidor respondió con un error) o `DENIED`.
- Los argumentos se guardan solo como un hash SHA-256, así que rutas, consultas y secretos no terminan en el registro.
- Cada línea guarda el hash de la anterior. Editar o borrar una línea rompe la cadena, y `verify` te dice dónde:

```bash
npx -y github:hvilleg-dev/mcp-gateway-lite-dev verify audit.jsonl
# OK: 42 entries, chain intact
```

## 🧰 Todas las opciones

```
mcp-gateway-lite-dev [opciones] -- <comando del servidor> [argumentos...]
mcp-gateway-lite-dev verify <audit.jsonl>

  --mode <modo>       read-only | no-destructive | off   (por defecto: read-only)
  --allow <nombres>   siempre permitir estas herramientas (separadas por comas, comodín *)
  --deny <nombres>    siempre bloquear estas herramientas (gana sobre --allow)
  --audit <archivo>   agregar un registro de auditoría JSONL encadenado
  --show-blocked      mantener visibles en tools/list las herramientas bloqueadas
```

## 📦 Úsalo como biblioteca

La misma política y el mismo registro están disponibles dentro del proceso, para herramientas que registras tú:

```javascript
const { MCPGateway } = require('mcp-gateway-lite-dev');

const gateway = new MCPGateway({ mode: 'read-only', auditFile: 'audit.jsonl' });
gateway.registerTool({ name: 'get_user', annotations: { readOnlyHint: true } }, async ({ id }) => ({ id }));
gateway.registerTool({ name: 'delete_user', annotations: { readOnlyHint: false } }, async () => {});

await gateway.executeTool('get_user', { id: '123' });   // se ejecuta
await gateway.executeTool('delete_user', { id: '123' }); // lanza un error: no permitido
```

La API de la v1 (`readOnly: true` e `isWrite` en las herramientas) sigue funcionando. También se exportan `startProxy`, `Policy`, `AuditLog` y `verifyFile`.

## ⚠️ Límites

- Solo servidores stdio. Los servidores remotos por HTTP todavía no pasan por el proxy.
- Solo se filtra `tools/call`. Los recursos y los prompts pasan tal cual, porque leerlos no cambia nada en el servidor.
- Protege contra errores de un agente; no es un entorno aislado: se confía en una herramienta que su autor marcó como de solo lectura.

## 🧪 Desarrollo

```bash
npm test   # 19 pruebas: política, cadena de auditoría, API de biblioteca y el proxy contra un servidor MCP de prueba
```

Sin dependencias en tiempo de ejecución. Probado en Linux, Windows y macOS con Node 18, 20, 22 y 24.

## 🤝 Contribuir

Lee [CONTRIBUTING.es.md](CONTRIBUTING.es.md) y el [código de conducta](CODE_OF_CONDUCT.es.md). Reporta los problemas de seguridad en privado, como explica la [política de seguridad](SECURITY.es.md).

---

## 📄 Licencia

[MIT](LICENSE) © [Harold Villegas](https://github.com/hvilleg-dev)

## 📞 Contacto

- **GitHub:** [@hvilleg-dev](https://github.com/hvilleg-dev)
- **LinkedIn:** [Harold Villegas](https://www.linkedin.com/in/harold-villegas/)
- **Email:** [hvilleg@gmail.com](mailto:hvilleg@gmail.com)
- **Portafolio:** https://github.com/hvilleg-dev
