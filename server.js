
const express = require("express");
const cors = require("cors");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));
app.get("/", (req, res) => {
  res.json({
    name: "HYPER DOWNLOADER",
    status: "Online",
    version: "1.0.0"
  });
});

app.post("/api/resolve", (req, res) => {
  const { url } = req.body;

  if (!url) {
    return res.status(400).json({
      success: false,
      message: "Video URL is required"
    });
  }

  let parsed;

  try {
    parsed = new URL(url);
  } catch {
    return res.status(400).json({
      success: false,
      message: "Invalid URL"
    });
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return res.status(400).json({
      success: false,
      message: "Invalid protocol"
    });
  }

  const host = parsed.hostname.toLowerCase();

  const platforms = {
    "youtube.com": "YouTube",
    "youtu.be": "YouTube",
    "instagram.com": "Instagram",
    "pinterest.com": "Pinterest",
    "pin.it": "Pinterest",
    "facebook.com": "Facebook",
    "x.com": "X",
    "twitter.com": "X",
    "reddit.com": "Reddit"
  };

  const platform = Object.entries(platforms)
    .find(([domain]) =>
      host === domain || host.endsWith("." + domain)
    );

  if (platform) {
    return res.json({
      success: true,
      platform: platform[1],
      downloadable: false,
      message: "Official or authorized download support required."
    });
  }

  const isDirectVideo =
    /\.(mp4|webm|mov)$/i.test(parsed.pathname);

  return res.json({
    success: true,
    platform: "Direct Link",
    downloadable: isDirectVideo,
    message: isDirectVideo
      ? "Direct video URL detected."
      : "No supported video file detected."
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log("HYPER DOWNLOADER running on " + PORT);
});
