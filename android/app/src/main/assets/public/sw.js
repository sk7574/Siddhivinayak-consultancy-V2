/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-8d0d8005'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "b9ba8ca4e685c24215b9f8cb860adc0c"
  }, {
    "url": "pwa-512x512.png",
    "revision": "8797b68f4e1a5d8ca9ed08286b35c6df"
  }, {
    "url": "pwa-192x192.png",
    "revision": "087f92820ed3b50369af6613acaa3b8f"
  }, {
    "url": "manifest.webmanifest",
    "revision": "1ce735546c6c2d1638696b51b0e49d6e"
  }, {
    "url": "index.html",
    "revision": "e929cb04e169309f9940c90646c1a28e"
  }, {
    "url": "icon.svg",
    "revision": "a0f4a82c2bafa044687063cbf3737885"
  }, {
    "url": "favicon.ico",
    "revision": "eabe86c30e81a49ec2382e72297afa79"
  }, {
    "url": "favicon-32x32.png",
    "revision": "75c072e2d64336e31fdfd582e9959839"
  }, {
    "url": "favicon-16x16.png",
    "revision": "ba2e364dcfb96cd6c2972a61b500fe56"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "3c14394e3ddf4aab83e90e93a8f4f006"
  }, {
    "url": "assets/xlsx-DYM4ZLHr.js",
    "revision": null
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/web-gdlE-x6i.js",
    "revision": null
  }, {
    "url": "assets/web-excgfV-7.js",
    "revision": null
  }, {
    "url": "assets/web-CG34Op9Z.js",
    "revision": null
  }, {
    "url": "assets/splash-screen.jpg",
    "revision": null
  }, {
    "url": "assets/noto-sans-devanagari-devanagari-700-normal-3-5MhxeQ.woff2",
    "revision": null
  }, {
    "url": "assets/noto-sans-devanagari-devanagari-700-normal-22nvNYos.woff",
    "revision": null
  }, {
    "url": "assets/noto-sans-devanagari-devanagari-600-normal-EPezCIjm.woff2",
    "revision": null
  }, {
    "url": "assets/noto-sans-devanagari-devanagari-600-normal-Dtupgvsl.woff",
    "revision": null
  }, {
    "url": "assets/noto-sans-devanagari-devanagari-500-normal-DRW-tU1m.woff",
    "revision": null
  }, {
    "url": "assets/noto-sans-devanagari-devanagari-500-normal-B-jOcx7y.woff2",
    "revision": null
  }, {
    "url": "assets/noto-sans-devanagari-devanagari-400-normal-yv3M94G_.woff2",
    "revision": null
  }, {
    "url": "assets/noto-sans-devanagari-devanagari-400-normal-C3l858Lb.woff",
    "revision": null
  }, {
    "url": "assets/index-ODrSEBj8.js",
    "revision": null
  }, {
    "url": "assets/index-BUWgEq3e.css",
    "revision": null
  }, {
    "url": "assets/app-logo.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG-20261219-WA5915_ff53e64e.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG-20261219-WA5169_3a652a79.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG-20261218-WA9408_2f7fb7c6.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG-20261218-WA7806_5dd0d856.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "3c14394e3ddf4aab83e90e93a8f4f006"
  }, {
    "url": "favicon-16x16.png",
    "revision": "ba2e364dcfb96cd6c2972a61b500fe56"
  }, {
    "url": "favicon-32x32.png",
    "revision": "75c072e2d64336e31fdfd582e9959839"
  }, {
    "url": "favicon.ico",
    "revision": "eabe86c30e81a49ec2382e72297afa79"
  }, {
    "url": "pwa-192x192.png",
    "revision": "087f92820ed3b50369af6613acaa3b8f"
  }, {
    "url": "pwa-512x512.png",
    "revision": "8797b68f4e1a5d8ca9ed08286b35c6df"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "b9ba8ca4e685c24215b9f8cb860adc0c"
  }, {
    "url": "assets/app-logo.jpg",
    "revision": "5fff1864daa8d04769d1b0b809b9203c"
  }, {
    "url": "assets/splash-screen.jpg",
    "revision": "3e8951bd0cefca90e0a3d7ee5fb4d281"
  }, {
    "url": "manifest.webmanifest",
    "revision": "1ce735546c6c2d1638696b51b0e49d6e"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(({
    sameOrigin,
    url,
    request
  }) => sameOrigin && request.method === "GET" && !url.pathname.endsWith("sw.js") && !url.search.includes("dev-sw"), new workbox.NetworkFirst({
    "cacheName": "same-origin-app-cache",
    "networkTimeoutSeconds": 3,
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 250,
      maxAgeSeconds: 2592000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
