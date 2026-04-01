import { defineConfig } from '@tarojs/cli'
import path from 'path'
import devConfig from './dev'
import prodConfig from './prod'

export default defineConfig(async (merge) => {
  const baseConfig = {
    projectName: 'xwk-wx',
    date: '2026-03-25',
    designWidth: 750,
    deviceRatio: {
      640: 2.34 / 2,
      750: 1,
      375: 2,
      828: 1.81 / 2,
    },
    sourceRoot: 'src',
    outputRoot: process.env.TARO_ENV === 'h5' ? 'dist_h5' : 'dist',
    plugins: ['@tarojs/plugin-framework-react'],
    defineConstants: {},
    copy: {
      patterns: [{
        from: 'src/assets/',
        to: `${process.env.TARO_ENV === 'h5' ? 'dist_h5' : 'dist'}/assets/`,
      }],
      options: {},
    },
    framework: 'react',
    compiler: {
      type: 'webpack5',
      prebundle: { enable: false },
    },
    cache: { enable: false },
    alias: {
      '@': path.resolve(__dirname, '..', 'src'),
    },
    mini: {
      postcss: {
        pxtransform: { enable: true, config: {} },
        cssModules: {
          enable: true,
          config: {
            namingPattern: 'module',
            generateScopedName: '[name]__[local]___[hash:base64:5]',
          },
        },
      },
    },
    h5: {
      publicPath: '/xwk/',
      staticDirectory: 'static',
      router: {
        mode: 'hash',
      },
      webpackChain(chain) {
        chain.optimization.minimizers.delete('cssoWebpackPlugin')
        chain.module
          .rule('media')
          .test(/\.(mp4|webm|ogg)$/)
          .type('asset/resource')
          .set('generator', { filename: 'static/media/[name].[hash:8][ext]' })
      },
      devServer: {
        port: 5180,
        host: 'localhost',
        proxy: {
          '/api/v1': {
            target: 'http://219.147.100.45:20357',
            changeOrigin: true,
          },
        },
      },
      postcss: {
        pxtransform: {
          enable: true,
          config: {
            baseFontSize: 20,
            maxRootSize: 36,
          },
        },
        autoprefixer: { enable: true, config: {} },
        cssModules: {
          enable: true,
          config: {
            namingPattern: 'module',
            generateScopedName: '[name]__[local]___[hash:base64:5]',
          },
        },
      },
    },
  }
  if (process.env.NODE_ENV === 'development') {
    return merge({}, baseConfig, devConfig)
  }
  return merge({}, baseConfig, prodConfig)
})
