
const express = require("express");
const cors = require("cors");
const dns = require("dns").promises;
const net = require("net");
const path = require("path");

const app = express();

app.use(cors());
app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "Public")));

const PORT = process.env.PORT || 3000;
const MAX_SIZE = 100 * 1024 * 1024;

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

function isPrivateIP(ip) {
  const version = net.isIP(ip);

  if (version === 4) {
    const p = ip.split(".").map(Number);
    return (
      p[0] === 10 ||
      p[0] === 127 ||
      p[0] === 0 ||
      p[0] === 169 && p[1] === 254 ||
      p[0] === 172 && p[1] >= 16 && p[1] <= 31 ||
      p[0] === 192 && p[1] === 168 ||
      p[0] >= 224
    );
  }

  if (version === 6) {
    const a = ip.toLowerCase();
    return (
      a === "::1" ||
      a === "::" ||
      a.startsWith("fc") ||
      a.startsWith("fd") ||
      a.startsWith("fe80:") ||
      a.startsWith("::ffff:127.") ||
      a.startsWith("::ffff:10.") ||
      a.startsWith("::ffff:192.168.")
    );
  }

  return true;
}

async function validateURL(value) {
  const url = new URL(value);

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Invalid protocol");
  }

  if (
    !url.hostname ||
    url.username ||
    url.password ||
    url.port && !["80", "443"].includes(url.port)
  ) {
    throw new Error("Invalid URL");
  }

  const host = url.hostname.toLowerCase();

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    net.isIP(host) && isPrivateIP(host)
  ) {
    throw new Error("Private address blocked");
  }

  if (!net.isIP(host)) {
    const records = await dns.lookup(host, { all: true });

    if (!records.length || records.some(r => isPrivateIP(r.address))) {
      throw new Error("Unsafe host blocked");
    }
  }

  return url;
}

// Backend status
app.get("/api/health", (req, res) => {
  res.json({
    name: "HYPER DOWNLOADER",
    status: "Online",
    version: "1.1.0"
  });
});

// Detect platform
app.post("/api/resolve", async (req, res) => {
  try {
    const { url } = req.body;

    if (!url) {
      return res.status(400).json({
        success: false,
        message: "Video URL is required"
      });
    }

    const parsed = new URL(url);

    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error("Invalid URL");
    }

    const host = parsed.hostname.toLowerCase();

    const match = Object.entries(platforms).find(
      ([domain]) =>
        host === domain || host.endsWith("." + domain)
    );

    if (match) {
      return res.json({
        success: true,
        platform: match[1],
        downloadable: false,
        message: "Official or authorized download support required."
      });
    }

    const direct = /\.(mp4|webm|mov)$/i.test(parsed.pathname);

    res.json({
      success: true,
      platform: "Direct Link",
      downloadable: direct,
      message: direct
        ? "Direct video URL detected."
        : "No supported video file detected."
    });

  } catch (error) {
    res.status(400).json({
      success: false,
      message: "Invalid URL"
    });
  }
});

// Download authorized direct video links
app.get("/api/download", async (req, res) => {
  let upstream;

  try {
    const input = req.query.url;

    if (!input || typeof input !== "string") {
      return res.status(400).send("Video URL required");
    }

    let target = await validateURL(input);
    let response;

    for (let i = 0; i <= 3; i++) {
      response = await fetch(target, {
        redirect: "manual",
        signal: AbortSignal.timeout(30000)
      });

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get("location");

        if (!location || i === 3) {
          throw new Error("Too many redirects");
        }

        target = await validateURL(
          new URL(location, target).href
        );
        continue;
      }

      break;
    }

    if (!response || !response.ok) {
      throw new Error("Video could not be fetched");
    }

    const type = response.headers.get("content-type") || "";
    const size = Number(response.headers.get("content-length") || 0);

    if (
      !/^video\/(mp4|webm|quicktime|x-matroska)/i.test(type) &&
      !/\.(mp4|webm|mov)$/i.test(target.pathname)
    ) {
      throw new Error("Unsupported video format");
    }

    if (size > MAX_SIZE) {
      throw new Error("File exceeds 100 MB limit");
    }

    const extension =
      target.pathname.match(/\.(mp4|webm|mov)$/i)?.[0] || ".mp4";

    res.setHeader("Content-Type", type || "application/octet-stream");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="hyper-video${extension}"`
    );

    if (size) {
      res.setHeader("Content-Length", size);
    }

    upstream = response.body;

    const reader = upstream.getReader();

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;
      if (res.destroyed) {
        await reader.cancel();
        return;
      }

      if (!res.write(Buffer.from(value))) {
        await new Promise(resolve => res.once("drain", resolve));
      }
    }

    res.end();

  } catch (error) {
    console.error("Download error:", error.message);

    if (!res.headersSent) {
      res.status(400).send(error.message || "Download failed");
    } else {
      res.destroy();
    }
  }
});

app.listen(PORT, () => {
  console.log("HYPER DOWNLOADER running on port " + PORT);
});
