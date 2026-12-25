import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'astro/zod';
import { parse } from 'yaml';
import { PUBLISHED_VERSION } from '../config.ts';
import { resumeSchema, type Resume } from './schema.ts';
import { formatMonth } from './text.ts';

const VERSIONS_DIR = 'src/data/resumes';

export interface ResumeVersion {
  /** `YYYY-MM`, taken from the file name. */
  id: string;
  version: number;
  label: string;
  /** True for the version the site publishes (see src/config.ts). */
  isPublished: boolean;
  data: Resume;
}

/** Reads and checks a YAML file. The error names the file and each wrong field. */
export function readYaml<T extends z.ZodType>(file: string, schema: T): z.infer<T> {
  const result = schema.safeParse(parse(readFileSync(file, 'utf8')));
  if (result.success) return result.data;
  const issues = result.error.issues.map((issue) => `- ${[...issue.path, ''].join('.')} ${issue.message}`);
  throw new Error(`${file} is not valid:\n${issues.join('\n')}`);
}

/** All versions, newest first. */
export function getVersions(): ResumeVersion[] {
  const versions = readdirSync(VERSIONS_DIR)
    .filter((file) => file.endsWith('.yaml'))
    .map((file) => {
      const id = path.basename(file, '.yaml');
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(id)) throw new Error(`${VERSIONS_DIR}/${file} must be named YYYY-MM.yaml`);
      const data = readYaml(path.join(VERSIONS_DIR, file), resumeSchema);
      return { id, version: data.version, label: formatMonth(id), isPublished: false, data };
    })
    .sort((a, b) => b.version - a.version);

  versions.forEach((v, i) => {
    if (v.version === versions[i + 1]?.version) throw new Error(`${v.id} and ${versions[i + 1].id} both claim version ${v.version}`);
  });
  const published = PUBLISHED_VERSION === 'latest' ? versions[0] : versions.find((v) => v.id === PUBLISHED_VERSION);
  if (!published) throw new Error(`src/config.ts publishes "${PUBLISHED_VERSION}", which is not in ${VERSIONS_DIR}`);
  published.isPublished = true;
  return versions;
}

export const getPublished = (): ResumeVersion => getVersions().find((v) => v.isPublished)!;
