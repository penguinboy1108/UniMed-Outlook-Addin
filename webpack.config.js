/* eslint-disable no-undef */

const devCerts = require("office-addin-dev-certs");
const CopyWebpackPlugin = require("copy-webpack-plugin");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const webpack = require("webpack");

const urlDev = "https://localhost:3000/";
// Keep build output local for this PoC unless a hosted HTTPS origin is explicitly configured.
const urlProd = process.env.ADDIN_BASE_URL || urlDev;

async function getHttpsOptions() {
  const httpsOptions = await devCerts.getHttpsServerOptions();
  return { ca: httpsOptions.ca, key: httpsOptions.key, cert: httpsOptions.cert };
}

module.exports = async (env, options) => {
  const dev = options.mode === "development";
  const mode = process.env.ADDIN_MODE || (dev ? "demo" : "connected");
  if (!["demo", "connected"].includes(mode) || (!dev && mode === "demo"))
    throw new Error("Demo mode is development-only.");
  const configured = [
    "ADDIN_TENANT_ID",
    "ADDIN_CLIENT_ID",
    "ADDIN_API_BASE_URL",
    "ADDIN_API_SCOPE",
  ].some((key) => process.env[key]);
  const authConfig =
    mode === "connected" && configured
      ? {
          tenantId: process.env.ADDIN_TENANT_ID || "",
          clientId: process.env.ADDIN_CLIENT_ID || "",
          apiBaseUrl: process.env.ADDIN_API_BASE_URL || "",
          scope: process.env.ADDIN_API_SCOPE || "",
          enableDialogFallback: process.env.ADDIN_DIALOG_FALLBACK === "true",
        }
      : null;
  const config = {
    devtool: "source-map",
    entry: {
      polyfill: ["core-js/stable", "regenerator-runtime/runtime"],
      react: ["react", "react-dom"],
      taskpane: {
        import: ["./src/taskpane/index.tsx", "./src/taskpane/taskpane.html"],
        dependOn: "react",
      },
      commands: "./src/commands/commands.ts",
    },
    output: {
      clean: true,
    },
    resolve: {
      extensions: [".ts", ".tsx", ".html", ".js"],
    },
    module: {
      rules: [
        {
          test: /\.ts$/,
          exclude: /node_modules/,
          use: {
            loader: "babel-loader",
          },
        },
        {
          test: /\.tsx?$/,
          exclude: /node_modules/,
          use: ["ts-loader"],
        },
        {
          test: /\.html$/,
          exclude: /node_modules/,
          use: "html-loader",
        },
        {
          test: /\.(png|jpg|jpeg|ttf|woff|woff2|gif|ico)$/,
          type: "asset/resource",
          generator: {
            filename: "assets/[name][ext][query]",
          },
        },
      ],
    },
    plugins: [
      new webpack.DefinePlugin({
        __BUILD_MODE__: JSON.stringify(dev ? "development" : "production"),
        __ADDIN_MODE__: JSON.stringify(mode),
        __ADDIN_CONFIG__: JSON.stringify(authConfig),
      }),
      // Transpiled async control flow can retain an unreachable dynamic import.
      // Explicitly remove its module so production contains no fixture chunk or source map.
      ...(!dev ? [new webpack.IgnorePlugin({ resourceRegExp: /^\.\/mock\/runtime$/ })] : []),
      new HtmlWebpackPlugin({
        filename: "taskpane.html",
        template: "./src/taskpane/taskpane.html",
        chunks: ["polyfill", "taskpane", "react"],
      }),
      new CopyWebpackPlugin({
        patterns: [
          {
            from: "assets/*",
            to: "assets/[name][ext][query]",
          },
          {
            from: "manifest*.xml",
            to: "[name]" + "[ext]",
            transform(content) {
              if (dev) {
                return content;
              } else {
                return content.toString().replace(new RegExp(urlDev, "g"), urlProd);
              }
            },
          },
        ],
      }),
      new HtmlWebpackPlugin({
        filename: "commands.html",
        template: "./src/commands/commands.html",
        chunks: ["polyfill", "commands"],
      }),
      new HtmlWebpackPlugin({
        filename: "dialog-signin.html",
        template: "./src/auth/dialog-signin.html",
        chunks: ["polyfill", "dialog-signin"],
      }),
      new webpack.ProvidePlugin({
        Promise: ["es6-promise", "Promise"],
      }),
    ],
    devServer: {
      hot: true,
      headers: {
        "Access-Control-Allow-Origin": "*",
      },
      server: {
        type: "https",
        options:
          env.WEBPACK_BUILD || options.https !== undefined
            ? options.https
            : await getHttpsOptions(),
      },
      port: process.env.npm_package_config_dev_server_port || 3000,
    },
  };
  config.entry["dialog-signin"] = "./src/auth/dialog-signin.ts";

  if (dev && env.UI_TESTS) {
    config.entry["auth-harness"] = "./tests/ui/auth-harness.tsx";
    config.plugins.push(
      new HtmlWebpackPlugin({
        filename: "auth-harness.html",
        template: "./tests/ui/editor-harness.html",
        chunks: ["polyfill", "auth-harness"],
      })
    );
    config.entry["editor-harness"] = "./tests/ui/editor-harness.tsx";
    config.plugins.push(
      new HtmlWebpackPlugin({
        filename: "editor-harness.html",
        template: "./tests/ui/editor-harness.html",
        chunks: ["polyfill", "editor-harness"],
      })
    );
  }

  return config;
};
