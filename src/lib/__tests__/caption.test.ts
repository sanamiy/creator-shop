import { describe, expect, it } from "vitest";
import { extractFirstSentence, extractHashtags, extractMentions } from "../caption";

describe("extractFirstSentence", () => {
  it("最初の句点までを一言目にする", () => {
    expect(extractFirstSentence("新作のクッションファンデ、21番にしました。ツヤ感が最高\n#コスメ")).toBe(
      "新作のクッションファンデ、21番にしました。",
    );
  });
  it("感嘆符でも区切る", () => {
    expect(extractFirstSentence("このスニーカー本当に軽い！！毎日履いてます")).toBe("このスニーカー本当に軽い！！");
  });
  it("句点が無ければ最初の行", () => {
    expect(extractFirstSentence("ロングセラーの美容液リピ中\n2本目です")).toBe("ロングセラーの美容液リピ中");
  });
  it("先頭の空行や絵文字だけの行は飛ばす", () => {
    expect(extractFirstSentence("\n✨✨\n春のワンピース届いた。")).toBe("春のワンピース届いた。");
  });
  it("英語のピリオドは後ろが空白のときだけ文末", () => {
    expect(extractFirstSentence("Loving the new Vol.2 palette. So pretty")).toBe("Loving the new Vol.2 palette.");
  });
  it("空なら空文字", () => {
    expect(extractFirstSentence(null)).toBe("");
    expect(extractFirstSentence("")).toBe("");
  });
});

describe("ハッシュタグとメンション", () => {
  it("抜き出せる", () => {
    const c = "今日のメイク。 #ブランドA #cushion_foundation @brand.official. thanks @friend_1";
    expect(extractHashtags(c)).toEqual(["ブランドA", "cushion_foundation"]);
    expect(extractMentions(c)).toEqual(["brand.official", "friend_1"]);
  });
});
