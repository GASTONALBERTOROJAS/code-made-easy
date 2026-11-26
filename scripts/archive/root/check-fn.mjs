import { createServerFn } from '@tanstack/react-start';
const fn = createServerFn({ method: 'POST' }).inputValidator((d) => d);
console.log(Object.keys(fn));
