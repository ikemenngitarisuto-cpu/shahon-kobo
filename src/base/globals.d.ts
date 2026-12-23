/* 組み立てのときに埋め込む値（tools/bundle.js の define） */
declare const APP_VERSION: string;
declare const WORKER_SRC: string;
declare const HELP_MD: string;
interface Window { Grimoire: any; __booted?: boolean; }
interface FontFaceSet { add(f: FontFace): FontFaceSet; delete(f: FontFace): boolean; }
