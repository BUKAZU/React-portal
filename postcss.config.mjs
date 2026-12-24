/** @type {import('postcss-load-config').Config} */
import postcssImport from 'postcss-import';
import postcssNested from 'postcss-nested';
import autoprefixer from 'autoprefixer';

const config = {
  plugins: [postcssImport, postcssNested, autoprefixer]
};

export default config;
