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
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "402b66900e731ca748771b6fc5e7a068"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "c1f858df492c855a0fe214a9352e9bd4"
  }, {
    "url": "pwa-512x512.png",
    "revision": "3d4e374b9e2669d47f6538da345139b8"
  }, {
    "url": "pwa-192x192.png",
    "revision": "f0b95c32ca6988912afb57219b701e91"
  }, {
    "url": "index.html",
    "revision": "45ae3100939bd3315110b41885cdf45f"
  }, {
    "url": "icon.svg",
    "revision": "4c75b1c10690c6fc8e7081abce4a45e8"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "b688f2405c279bace7efbd021aa1c45d"
  }, {
    "url": "assets/vendor-three-BLUjB67x.js",
    "revision": null
  }, {
    "url": "assets/vendor-react-X3WfYY70.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-BRlR8Aap.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-XKyaHtl9.js",
    "revision": null
  }, {
    "url": "assets/rgs_voice_stage_1796090753513-Dm3cwaZH.jpg",
    "revision": null
  }, {
    "url": "assets/rgs_typing_cyber_1796090755439-DDm0e1f8.jpg",
    "revision": null
  }, {
    "url": "assets/rgs_team_studio_1796090756105-DdYllw8H.jpg",
    "revision": null
  }, {
    "url": "assets/rgs_royal_palace_1796090754708-CYjEx_4o.jpg",
    "revision": null
  }, {
    "url": "assets/rgs_ocean_yacht_1796090754069-HpB-Y4Hh.jpg",
    "revision": null
  }, {
    "url": "assets/rgs_hero_showcase_1796090753061-CsC2wzCs.jpg",
    "revision": null
  }, {
    "url": "assets/ioisplay_party_lounge_1795361181501-DjHkvu3R.jpg",
    "revision": null
  }, {
    "url": "assets/index-CPqjslmL.js",
    "revision": null
  }, {
    "url": "assets/index-B_2Rv6OU.css",
    "revision": null
  }, {
    "url": "assets/game_undercover_spy_1795361181362-B4vtuEHY.jpg",
    "revision": null
  }, {
    "url": "assets/game_ludo_arena_1795361181098-BE_EV2v5.jpg",
    "revision": null
  }, {
    "url": "assets/game_draw_guess_1795361181162-fgzu1EZn.jpg",
    "revision": null
  }, {
    "url": "assets/VoiceRoomView-B_JyO0Ty.js",
    "revision": null
  }, {
    "url": "assets/TasksView-CktXrTBG.js",
    "revision": null
  }, {
    "url": "assets/StoreAndAvatarView-DYvSzYT7.js",
    "revision": null
  }, {
    "url": "assets/Spatial3DArena-WevzTtoG.js",
    "revision": null
  }, {
    "url": "assets/SocialHubView-Bxfl2tnT.js",
    "revision": null
  }, {
    "url": "assets/RoomInfoModal-DrnqSlgK.js",
    "revision": null
  }, {
    "url": "assets/RewardsAndRanksView-st2mha9u.js",
    "revision": null
  }, {
    "url": "assets/RGSStatusAndPostStudio-DxuqlR1b.js",
    "revision": null
  }, {
    "url": "assets/ProfileView-BSVZBppI.js",
    "revision": null
  }, {
    "url": "assets/MomentsView-D42p7kJX.js",
    "revision": null
  }, {
    "url": "assets/LobbyView-DDhA7Wrf.js",
    "revision": null
  }, {
    "url": "assets/GamesHubView-DIwGz2qF.js",
    "revision": null
  }, {
    "url": "assets/Avatar3D-B9yO-9la.js",
    "revision": null
  }, {
    "url": "assets/AdminAnalyticsView-K3BKkh3L.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "b688f2405c279bace7efbd021aa1c45d"
  }, {
    "url": "icon.svg",
    "revision": "4c75b1c10690c6fc8e7081abce4a45e8"
  }, {
    "url": "pwa-192x192.png",
    "revision": "f0b95c32ca6988912afb57219b701e91"
  }, {
    "url": "pwa-512x512.png",
    "revision": "3d4e374b9e2669d47f6538da345139b8"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "c1f858df492c855a0fe214a9352e9bd4"
  }, {
    "url": "manifest.webmanifest",
    "revision": "eeb2903a6fe9661eda43175b1e136526"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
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
