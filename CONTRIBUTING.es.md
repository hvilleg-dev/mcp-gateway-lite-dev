# Contribuir a mcp-gateway-lite-dev

[English](CONTRIBUTING.md) · **Español**

Gracias por ayudar. Los pull requests pequeños y enfocados son los más fáciles de revisar.

```bash
git clone https://github.com/hvilleg-dev/mcp-gateway-lite-dev.git
cd mcp-gateway-lite-dev
npm test
```

No hay nada que instalar. Necesitas Node.js 18 o superior.

1. Crea una rama: `git checkout -b feat/transporte-http`.
2. Agrega una prueba. `tests/proxy.test.js` ejecuta el comando real contra el servidor de prueba de `tests/fixtures/fake-server.js`.
3. Ejecuta `npm test`.
4. Actualiza `CHANGELOG.md` y los dos README (inglés y español) cuando cambie el comportamiento.
5. Usa [Conventional Commits](https://www.conventionalcommits.org/es/): `feat(policy): permitir herramientas por nombre de servidor`.
6. Abre el pull request contra `master`. La CI corre en Linux, Windows y macOS con Node.js 18, 20, 22 y 24.

Mantén el proyecto sin dependencias en tiempo de ejecución, y nunca debilites el modo `read-only` por defecto sin una prueba que muestre por qué.

Por favor, sigue el [código de conducta](CODE_OF_CONDUCT.es.md).
