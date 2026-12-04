import { CORE } from "./dict/core";
import { PAGES } from "./dict/pages";
import { SETTINGS } from "./dict/settings";
import { EXTRA } from "./dict/extra";
import { SHELL } from "./dict/shell";
import { PEOPLE } from "./dict/people";
import { OVERVIEW } from "./dict/overview";
import { MONEY } from "./dict/money";
import { SERVER } from "./dict/server";

/** [English, O'zbekcha, Русский] — butun ilova lug'ati */
export const ENTRIES: Array<[string, string, string]> = [
  ...CORE, ...PAGES, ...SETTINGS, ...EXTRA, ...SHELL, ...PEOPLE, ...OVERVIEW, ...MONEY, ...SERVER,
];
