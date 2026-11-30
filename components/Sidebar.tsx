
"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createPlaylist,
  getPlaylists,
  type Playlist,
} from "../src/lib/playlists";

const categories = [
  "動画",
  "ショート",
  "配信",
  "クリップ",
  "記事",
  "その他",
];

export default function Sidebar() {
  const pathname = usePathname();

  const [showCreate, setShowCreate] = useState(false);
  const [playlistName, setPlaylistName] = useState("");
  const [creating, setCreating] = useState(false);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  async function loadPlaylists() {
    try {
      const data = await getPlaylists();
      setPlaylists(data);
    } catch (error) {
      console.error("マイリスト取得エラー:", error);
    }
  }

  useEffect(() => {
    void loadPlaylists();

    const handleUpdate = () => {
      void loadPlaylists();
    };

    window.addEventListener("playlists-updated", handleUpdate);

    return () => {
      window.removeEventListener("playlists-updated", handleUpdate);
    };
  }, []);

  async function handleCreatePlaylist() {
    const name = playlistName.trim();

    if (!name) {
      alert("マイリスト名を入力してください。");
      return;
    }

    if (creating) return;

    try {
      setCreating(true);

      await createPlaylist(name);

      window.dispatchEvent(new Event("playlists-updated"));

      setPlaylistName("");
      setShowCreate(false);

      alert("マイリストを作成しました！");
    } catch (error) {
      console.error("マイリスト作成エラー:", error);

      alert(
        error instanceof Error
          ? error.message
          : "マイリストの作成に失敗しました。"
      );
    } finally {
      setCreating(false);
    }
  }

  const linkStyle =
    "block px-4 py-2 text-base font-semibold text-[#DDDDDD] transition hover:text-white";

  const activeStyle = "text-white";

  return (
    <>
      <nav className="mb-6 space-y-1 font-sans">

        {/* 基本メニュー */}
        <div className="space-y-1">
          <Link
            href="/"
            className={`${linkStyle} ${
              pathname === "/" ? activeStyle : ""
            }`}
          >
            ホーム
          </Link>

          <Link
            href="/mypage"
            className={`${linkStyle} ${
              pathname === "/mypage" ? activeStyle : ""
            }`}
          >
            マイページ
          </Link>

          <Link
            href="/post"
            className={linkStyle}
          >
            ＋ 投稿する
          </Link>
        </div>

        <div className="my-4 border-t border-[#666666]" />

        {/* カテゴリー */}
        <div className="space-y-1">
          {categories.map((category) => (
            <Link
              key={category}
              href={`/?category=${encodeURIComponent(category)}`}
              className={linkStyle}
            >
              {category}
            </Link>
          ))}
        </div>

        <div className="my-4 border-t border-[#666666]" />

        {/* マイリスト */}
        <div className="space-y-1">
          <p className="px-4 py-2 text-sm font-bold text-[#AAAAAA]">
            マイリスト
          </p>

          <Link
            href="/?playlist=all"
            className={linkStyle}
          >
            すべて
          </Link>

          {playlists.map((playlist) => (
            <Link
              key={playlist.id}
              href={`/?playlist=${encodeURIComponent(playlist.id)}`}
              className={linkStyle}
            >
              {playlist.name}
            </Link>
          ))}

          <button
            type="button"
            onClick={() => {
              setPlaylistName("");
              setShowCreate(true);
            }}
            className={`${linkStyle} w-full text-left`}
          >
            ＋ マイリストを追加
          </button>
        </div>
      </nav>

      {/* マイリスト作成画面 */}
      {showCreate &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 p-4"
            onClick={() => {
              if (!creating) setShowCreate(false);
            }}
          >
            <div
              className="w-full max-w-md rounded-sm border border-[#666666] bg-[#424242] p-6 shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <h2 className="mb-5 text-xl font-extrabold text-[#EEEEEE]">
                マイリストを追加
              </h2>

              <label
                htmlFor="sidebar-playlist-name"
                className="mb-2 block text-sm font-bold text-[#DDDDDD]"
              >
                マイリスト名
              </label>

              <input
                id="sidebar-playlist-name"
                type="text"
                value={playlistName}
                onChange={(event) =>
                  setPlaylistName(event.target.value)
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    void handleCreatePlaylist();
                  }
                  if (event.key === "Escape" && !creating) {
                    setShowCreate(false);
                  }
                }}
                placeholder="例：アニメ、ゲーム、音楽"
                maxLength={30}
                autoFocus
                className="w-full rounded-sm border border-[#666666] bg-[#505050] px-4 py-3 font-semibold text-[#EEEEEE] outline-none placeholder:text-[#AAAAAA] focus:border-[#AAAAAA] focus:ring-2 focus:ring-[#777777]"
              />

              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setShowCreate(false)}
                  className="rounded-sm bg-[#505050] px-5 py-3 font-bold text-[#EEEEEE] transition hover:bg-[#606060] disabled:opacity-50"
                >
                  キャンセル
                </button>

                <button
                  type="button"
                  disabled={creating}
                  onClick={() => void handleCreatePlaylist()}
                  className="rounded-sm bg-[#707070] px-5 py-3 font-bold text-white transition hover:bg-[#808080] disabled:opacity-50"
                >
                  {creating ? "作成中..." : "作成する"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
