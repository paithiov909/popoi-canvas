import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'renderer', test: /node_modules\/(?:konva|react-konva|react-reconciler)\// },
            { name: 'react', test: /node_modules\/(?:react|react-dom|scheduler)\// },
            { name: 'schema', test: /node_modules\/zod\// },
          ],
        },
      },
    },
  },
})
