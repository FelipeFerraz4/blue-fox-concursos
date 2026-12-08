// Desenvolvimento. A API é chamada na mesma origem (/api): o `ng serve` repassa para
// localhost:3002 (proxy.conf.json) e, no Docker, o nginx do front repassa para a API.
export const environment = {
  production: false,
  apiUrl: '/api',
  keycloak: {
    // Porta do Keycloak local (KC_PORT do blue-fox-iam/.env.dev)
    url: 'http://localhost:8081/auth',
    realm: 'blue-fox-global-group',
    clientId: 'blue-fox-concursos-web-local',
  },
};
