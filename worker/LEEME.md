# Secretario de Corner: puesta en marcha

Necesitas un ordenador con Node.js, una cuenta de Cloudflare (el plan gratuito basta) y una clave de la API de Claude.

1. En https://platform.claude.com crea la clave, añade saldo y **pon un límite de gasto mensual**.
2. En `wrangler.toml`, escribe en `ALLOWED_ORIGIN` la dirección de tu PWA, solo el dominio y sin barra final.
   Para `https://ana.github.io/corner/` es `https://ana.github.io`.
3. En esta carpeta:

       npm install
       npx wrangler login
       npx wrangler deploy
       npx wrangler secret put ANTHROPIC_API_KEY
       npx wrangler secret put CORNER_TOKEN

   `CORNER_TOKEN` es un código de acceso que inventas tú: largo, al azar y de 20 caracteres o más
   (por ejemplo, el resultado de `openssl rand -hex 24`).
4. En Corner, abre Ajustes > Conectar el secretario. Pega la dirección `https://….workers.dev` que te dio
   `wrangler deploy` y el mismo código de acceso.

Para usar otro modelo, añade `MODEL = "claude-sonnet-5-6"` (más barato) debajo de `[vars]` y vuelve a desplegar.
Si pierdes el móvil, cambia `CORNER_TOKEN` y el código anterior deja de servir.
