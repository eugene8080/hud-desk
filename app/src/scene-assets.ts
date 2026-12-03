import scenes from './scenes/scrims.json';

const assets = import.meta.glob<string>('./scenes/*.{svg,webp,jpg,jpeg,png}', {
  eager: true, query: '?url&no-inline', import: 'default',
});

export function sceneUrl(scene: keyof typeof scenes): string | undefined {
  const file = scenes[scene].file;
  return file ? assets[`./scenes/${file}`] : undefined;
}
