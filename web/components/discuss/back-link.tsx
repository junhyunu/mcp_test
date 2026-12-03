"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { isValidSlug } from "@/lib/slug";

/** 찾을 수 없음 화면에서 이 프로젝트 논의 목록으로 (not-found 는 params 를 받지 못해 주소에서 읽는다) */
export function DiscussBackLink() {
  const { slug } = useParams<{ slug: string }>();
  if (typeof slug !== "string" || !isValidSlug(slug)) return null;
  return (
    <Link href={`/p/${slug}/discuss`} className="btn-primary h-11 min-h-11 sm:h-10 sm:min-h-10">
      논의 목록으로
    </Link>
  );
}
