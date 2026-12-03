"use server";

import bcrypt from "bcryptjs";
import { ENTRY_PATH } from "@/lib/routes";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation";
import { getSession } from "@/lib/session";

export interface LoginState {
  error?: string;
}

export async function loginAction(
  _prevState: LoginState,
  formData: FormData
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    name: formData.get("name"),
    pin: formData.get("pin"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "입력값을 확인해주세요." };
  }

  const { name, pin } = parsed.data;

  // 이름은 중복될 수 있으므로 동명이인 후보 중 PIN이 일치하는 계정을 찾는다.
  // 로그인마다 실행되는 쿼리라 인증에 필요한 필드만 선택해 profileImage(Bytes)
  // 같은 무거운 컬럼을 불필요하게 끌고 오지 않게 한다.
  const candidates = await prisma.user.findMany({
    where: { name },
    select: { id: true, pinHash: true, status: true, role: true },
  });

  let matchedUser = null;
  for (const candidate of candidates) {
    if (await bcrypt.compare(pin, candidate.pinHash)) {
      matchedUser = candidate;
      break;
    }
  }

  if (!matchedUser) {
    return { error: "이름 또는 PIN이 일치하지 않습니다." };
  }
  if (matchedUser.status === "PENDING") {
    return { error: "관리자 승인 대기 중입니다. 승인 후 로그인할 수 있습니다." };
  }
  if (matchedUser.status === "REJECTED") {
    return { error: "가입이 거절되었습니다. 관리자에게 문의해주세요." };
  }
  if (matchedUser.status === "BANNED") {
    return { error: "이용이 제한된 계정입니다. 관리자에게 문의해주세요." };
  }

  const session = await getSession();
  session.userId = matchedUser.id;
  session.role = matchedUser.role;
  await session.save();

  const next = formData.get("next");
  const isSafeNext = typeof next === "string" && next.startsWith("/") && !next.startsWith("//");
  // 기본 목적지는 랜딩("/")이 아니라 진입 화면인 내 프로필이다.
  redirect(isSafeNext && next !== "/login" ? next : ENTRY_PATH);
}
