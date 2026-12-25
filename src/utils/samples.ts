import type { DetectedFormat } from '../types/playlist';

export const FORMAT_SAMPLES: Record<DetectedFormat, string> = {
  markdown: `# 프론트엔드 핵심 강의
- [React 19 새로운 기능 총정리](https://www.youtube.com/watch?v=dQw4w9WgXcQ)
- [TypeScript 실전 패턴](https://youtu.be/M7lc1UVf-VE?t=45)
- [Vite 빌드 최적화 쇼츠](https://www.youtube.com/shorts/aqz-KE-bpKQ)
- [중복 테스트 영상](https://www.youtube.com/watch?v=M7lc1UVf-VE)
- [유효하지 않은 일반 링크](https://example.com/not-youtube)`,

  text: `React 19 핵심 정리 - https://www.youtube.com/watch?v=dQw4w9WgXcQ
TypeScript 팁 | https://youtu.be/M7lc1UVf-VE
Vite 빌드 최적화
https://www.youtube.com/shorts/aqz-KE-bpKQ
잘못된 링크 - https://vimeo.com/123456`,

  html: `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
  <DT><A HREF="https://www.youtube.com/watch?v=dQw4w9WgXcQ">YouTube API 가이드 영상</A>
  <DT><A HREF="https://youtu.be/M7lc1UVf-VE">Google Developers 공식 데모</A>
  <DT><A HREF="https://music.youtube.com/watch?v=aqz-KE-bpKQ">작업용 배경음악</A>
</DL><p>`,

  json: JSON.stringify(
    {
      playlistName: 'JSON에서 가져온 추천 영상',
      items: [
        { name: 'React 성능 최적화', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
        { title: 'YouTube API v3 입문', link: 'https://youtu.be/M7lc1UVf-VE' },
        { name: '짧은 CSS 팁', url: 'https://www.youtube.com/shorts/aqz-KE-bpKQ' },
      ],
    },
    null,
    2,
  ),
};
