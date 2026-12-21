const imageRules: Array<[RegExp, string]> = [
  [/mariadb/i, 'mariadb'],
  [/mysql/i, 'mysql'],
  [/postgres|postgis|timescale/i, 'postgres'],
  [/redis|valkey|keydb/i, 'redis'],
  [/mongo/i, 'mongodb'],
  [/nginx/i, 'nginx'],
  [/httpd|apache2?(?!.*(kafka|cassandra))/i, 'apache'],
  [/phpmyadmin/i, 'phpmyadmin'],
  [/laravel|horizon|sail/i, 'laravel'],
  [/php|fpm/i, 'php'],
  [/nuxt/i, 'nuxt'],
  [/vue/i, 'vue'],
  [/react/i, 'react'],
  [/node|bun|deno/i, 'node'],
  [/python|django|flask|fastapi|uvicorn/i, 'python'],
  [/ruby|rails/i, 'ruby'],
  [/golang|\bgo\b/i, 'go'],
  [/openjdk|temurin|java|tomcat|gradle|maven/i, 'java'],
  [/rabbit/i, 'rabbitmq'],
  [/elasticsearch|opensearch/i, 'elasticsearch'],
  [/kibana/i, 'kibana'],
  [/minio/i, 'minio'],
  [/traefik/i, 'traefik'],
  [/caddy/i, 'caddy'],
  [/grafana/i, 'grafana'],
  [/prometheus/i, 'prometheus'],
  [/selenium|chrome/i, 'selenium'],
  [/meilisearch/i, 'meilisearch'],
  [/clickhouse/i, 'clickhouse'],
  [/influx/i, 'influxdb'],
  [/cassandra/i, 'cassandra'],
  [/kafka/i, 'kafka'],
  [/portainer/i, 'portainer'],
  [/wordpress/i, 'wordpress'],
  [/dotnet|aspnet/i, 'dotnet'],
  [/rust/i, 'rust'],
  [/supabase/i, 'supabase'],
  [/keycloak/i, 'keycloak'],
  [/vault/i, 'vault'],
  [/consul/i, 'consul'],
  [/nats/i, 'nats'],
  [/sqlite/i, 'sqlite'],
];

export const brandFor = (image: string, service?: string): string => {
  const bare = image.replace(/^.*\//, '');
  for (const text of [image, bare, service ?? '']) {
    const rule = imageRules.find(([pattern]) => pattern.test(text));
    if (rule) return rule[1];
  }
  return 'docker';
};

const folder = (cls: string, path: string): string =>
  `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;

export const projectSvg = (): string =>
  folder('f-closed', 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z') +
  folder('f-open', 'm6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2');
