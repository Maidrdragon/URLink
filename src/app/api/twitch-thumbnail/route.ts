
import { NextResponse } from "next/server";

export const runtime = "nodejs";

type TwitchResponse<T> = {
  data?: T[];
  message?: string;
};

type TwitchUser = {
  id: string;
  profile_image_url: string;
};

type TwitchStream = {
  thumbnail_url: string;
};

type TwitchVideo = {
  thumbnail_url: string;
};

type TwitchClip = {
  thumbnail_url: string;
};

let savedAccessToken = "";
let accessTokenExpiresAt = 0;

async function getTwitchAccessToken(
  clientId: string,
  clientSecret: string
): Promise<string> {
  if (
    savedAccessToken &&
    Date.now() < accessTokenExpiresAt
  ) {
    return savedAccessToken;
  }

  const response = await fetch(
    "https://id.twitch.tv/oauth2/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "client_credentials",
      }),
      cache: "no-store",
    }
  );

  const data = await response.json();

  if (!response.ok || !data.access_token) {
    throw new Error(
      data.message ?? "Twitch認証に失敗しました。"
    );
  }

  savedAccessToken = data.access_token;

  accessTokenExpiresAt =
    Date.now() +
    Math.max((data.expires_in ?? 3600) - 60, 60) *
      1000;

  return savedAccessToken;
}

async function twitchFetch<T>(
  endpoint: string,
  clientId: string,
  accessToken: string
): Promise<TwitchResponse<T>> {
  const response = await fetch(
    `https://api.twitch.tv/helix/${endpoint}`,
    {
      headers: {
        "Client-Id": clientId,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message ?? `Twitch APIエラー: ${response.status}`
    );
  }

  return data;
}

function isTwitchHost(host: string): boolean {
  return (
    host === "twitch.tv" ||
    host === "www.twitch.tv" ||
    host === "m.twitch.tv" ||
    host === "clips.twitch.tv"
  );
}

function formatThumbnail(
  url: string | null | undefined
): string | null {
  if (!url) return null;

  return url
    .replace("%{width}", "640")
    .replace("%{height}", "360");
}

async function getThumbnail(
  rawUrl: string,
  clientId: string,
  accessToken: string
): Promise<string | null> {
  let parsed: URL;

  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("URLの形式が正しくありません。");
  }

  if (!isTwitchHost(parsed.hostname.toLowerCase())) {
    throw new Error("TwitchのURLではありません。");
  }

  const segments = parsed.pathname
    .split("/")
    .filter(Boolean);

  // クリップ
  let clipSlug: string | null = null;

  if (parsed.hostname.toLowerCase() === "clips.twitch.tv") {
    clipSlug = segments[0] ?? null;
  } else if (segments[0] === "clip") {
    clipSlug = segments[1] ?? null;
  } else if (segments[1] === "clip") {
    clipSlug = segments[2] ?? null;
  }

  if (clipSlug) {
    const result = await twitchFetch<TwitchClip>(
      `clips?id=${encodeURIComponent(clipSlug)}`,
      clientId,
      accessToken
    );

    return formatThumbnail(
      result.data?.[0]?.thumbnail_url
    );
  }

  // アーカイブ・動画
  const videoMatch = parsed.pathname.match(
    /^\/videos\/(\d+)/
  );

  if (videoMatch) {
    const result = await twitchFetch<TwitchVideo>(
      `videos?id=${encodeURIComponent(videoMatch[1])}`,
      clientId,
      accessToken
    );

    return formatThumbnail(
      result.data?.[0]?.thumbnail_url
    );
  }

  // チャンネル
  const channel = segments[0];

  if (!channel) return null;

  const userResult = await twitchFetch<TwitchUser>(
    `users?login=${encodeURIComponent(channel.toLowerCase())}`,
    clientId,
    accessToken
  );

  const user = userResult.data?.[0];

  if (!user) return null;

  // 配信中のサムネイル
  const streamResult = await twitchFetch<TwitchStream>(
    `streams?user_id=${encodeURIComponent(user.id)}`,
    clientId,
    accessToken
  );

  const stream = streamResult.data?.[0];

  if (stream?.thumbnail_url) {
    return formatThumbnail(stream.thumbnail_url);
  }

  // 配信していない場合はチャンネル画像
  return user.profile_image_url || null;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const url = searchParams.get("url");

    if (!url) {
      return NextResponse.json(
        { thumbnail: null, error: "URLがありません。" },
        { status: 400 }
      );
    }

    const clientId = process.env.TWITCH_CLIENT_ID;
    const clientSecret = process.env.TWITCH_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        {
          thumbnail: null,
          error: "Twitch APIの環境変数が設定されていません。",
        },
        { status: 500 }
      );
    }

    const accessToken = await getTwitchAccessToken(
      clientId,
      clientSecret
    );

    const thumbnail = await getThumbnail(
      url,
      clientId,
      accessToken
    );

    return NextResponse.json(
      { thumbnail },
      {
        headers: {
          "Cache-Control":
            "public, s-maxage=300, stale-while-revalidate=600",
        },
      }
    );
  } catch (error) {
    console.error("Twitchサムネイル取得エラー:", error);

    return NextResponse.json(
      {
        thumbnail: null,
        error:
          error instanceof Error
            ? error.message
            : "取得に失敗しました。",
      },
      { status: 500 }
    );
  }
}
