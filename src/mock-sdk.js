(function () {
  "use strict";
  if (window.ytgame) return;

  var mem = "";
  var audio = true;
  var audioCbs = [];
  var pauseCbs = [];
  var resumeCbs = [];
  var log = [];

  function note(name, extra) {
    log.push({ name: name, extra: extra === undefined ? null : extra, t: Date.now() });
  }

  function unsub(list, cb) {
    return function () {
      var i = list.indexOf(cb);
      if (i >= 0) list.splice(i, 1);
    };
  }

  window.ytgame = {
    IN_PLAYABLES_ENV: false,
    SDK_VERSION: "mock",
    engagement: {
      sendScore: function (score) {
        note("sendScore", score);
        return Promise.resolve();
      },
    },
    game: {
      firstFrameReady: function () {
        note("firstFrameReady");
      },
      gameReady: function () {
        note("gameReady");
      },
      loadData: function () {
        note("loadData");
        return Promise.resolve(mem);
      },
      saveData: function (data) {
        var text = String(data);
        mem = text;
        note("saveData", text);
        return Promise.resolve();
      },
    },
    system: {
      isAudioEnabled: function () {
        return audio;
      },
      onAudioEnabledChange: function (cb) {
        audioCbs.push(cb);
        return unsub(audioCbs, cb);
      },
      onPause: function (cb) {
        pauseCbs.push(cb);
        return unsub(pauseCbs, cb);
      },
      onResume: function (cb) {
        resumeCbs.push(cb);
        return unsub(resumeCbs, cb);
      },
      getLanguage: function () {
        return Promise.resolve("en");
      },
    },
    health: {
      logError: function () {
        note("logError");
      },
      logWarning: function () {
        note("logWarning");
      },
    },
  };

  window.__mmMock = {
    log: log,
    setAudio: function (v) {
      audio = !!v;
      audioCbs.slice().forEach(function (cb) {
        cb(audio);
      });
    },
    pause: function () {
      pauseCbs.slice().forEach(function (cb) {
        cb();
      });
    },
    resume: function () {
      resumeCbs.slice().forEach(function (cb) {
        cb();
      });
    },
    getSave: function () {
      return mem;
    },
    setSave: function (s) {
      mem = String(s);
    },
  };
})();
