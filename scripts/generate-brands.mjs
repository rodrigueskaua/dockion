import * as si from 'simple-icons';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const brands = {
  mysql: { si: 'siMysql', dev: 'mysql' },
  mariadb: { si: 'siMariadb', dev: 'mariadb' },
  postgres: { si: 'siPostgresql', dev: 'postgresql' },
  redis: { si: 'siRedis', dev: 'redis' },
  mongodb: { si: 'siMongodb', dev: 'mongodb' },
  nginx: { si: 'siNginx', dev: 'nginx' },
  apache: { si: 'siApache', dev: 'apache' },
  node: { si: 'siNodedotjs', dev: 'nodejs' },
  php: { si: 'siPhp', dev: 'php' },
  laravel: { si: 'siLaravel', dev: 'laravel' },
  python: { si: 'siPython', dev: 'python' },
  ruby: { si: 'siRuby', dev: 'ruby' },
  go: { si: 'siGo', dev: 'go' },
  java: { si: 'siOpenjdk', dev: 'java' },
  rabbitmq: { si: 'siRabbitmq', dev: 'rabbitmq' },
  elasticsearch: { si: 'siElasticsearch', dev: 'elasticsearch' },
  kibana: { si: 'siKibana', dev: 'kibana' },
  minio: { si: 'siMinio' },
  traefik: { si: 'siTraefikproxy', dev: 'traefikproxy' },
  caddy: { si: 'siCaddy' },
  grafana: { si: 'siGrafana', dev: 'grafana' },
  prometheus: { si: 'siPrometheus', dev: 'prometheus' },
  phpmyadmin: { si: 'siPhpmyadmin' },
  selenium: { si: 'siSelenium', dev: 'selenium' },
  meilisearch: { si: 'siMeilisearch' },
  clickhouse: { si: 'siClickhouse', dev: 'clickhouse' },
  influxdb: { si: 'siInfluxdb', dev: 'influxdb' },
  cassandra: { si: 'siApachecassandra', dev: 'cassandra' },
  nuxt: { si: 'siNuxt', dev: 'nuxtjs' },
  vue: { si: 'siVuedotjs', dev: 'vuejs' },
  react: { si: 'siReact', dev: 'react' },
  sqlite: { si: 'siSqlite', dev: 'sqlite' },
  kafka: { si: 'siApachekafka', dev: 'apachekafka' },
  portainer: { si: 'siPortainer' },
  wordpress: { si: 'siWordpress', dev: 'wordpress' },
  dotnet: { si: 'siDotnet', dev: 'dot-net' },
  rust: { si: 'siRust', dev: 'rust' },
  supabase: { si: 'siSupabase', dev: 'supabase' },
  keycloak: { si: 'siKeycloak', dev: 'keycloak' },
  vault: { si: 'siVault', dev: 'vault' },
  consul: { si: 'siConsul', dev: 'consul' },
  nats: { si: 'siNatsdotio' },
  docker: { si: 'siDocker', dev: 'docker' },
};

const whiteTile = new Set(['mysql', 'mariadb', 'rust', 'vault', 'sqlite', 'selenium']);

const luminance = (hex) => {
  const value = parseInt(hex.slice(1), 16);
  const channel = (shift) => {
    const part = ((value >> shift) & 255) / 255;
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
};

const out = new URL('../media/brands/', import.meta.url);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const css = [];
let colored = 0;
for (const [id, source] of Object.entries(brands)) {
  const icon = si[source.si];
  if (!icon) {
    console.error(`missing ${source.si}`);
    process.exit(1);
  }
  const hex = '#' + icon.hex;
  const devFile = source.dev ? new URL(`../node_modules/devicon/icons/${source.dev}/${source.dev}-original.svg`, import.meta.url) : undefined;
  let svg;
  if (devFile && existsSync(devFile)) {
    svg = readFileSync(devFile, 'utf8');
    colored += 1;
  } else {
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${icon.path}" fill="${hex}"/></svg>`;
  }
  writeFileSync(new URL(`${id}.svg`, out), svg);
  const dark = luminance(hex) < 0.06 || whiteTile.has(id);
  css.push(`.ico.b-${id} { background: ${dark ? 'rgba(255, 255, 255, 0.92)' : hex + '33'}; }`);
}

writeFileSync(new URL('../media/brands.css', import.meta.url), css.join('\n') + '\n');
writeFileSync(new URL('../src/brands.ts', import.meta.url), `export const brandIds = ${JSON.stringify(Object.keys(brands))};\n`);
console.log(`wrote ${Object.keys(brands).length} brands, ${colored} from devicon`);
