export function getModuleThumbnail(title?: string | null): string {
  const normalized = (title ?? '').toLowerCase();

  if (/\b(dsa|data structure|algorithm|graph|tree|dynamic programming|leetcode)\b/.test(normalized)) {
    return '/module-banner.png';
  }
  if (/\b(system design|architecture|distributed|microservice|scalab|caching|load balanc)\b/.test(normalized)) {
    return '/thumbnails/system-design.svg';
  }
  if (/\b(ai|ml|machine learning|deep learning|generative|llm|neural|nlp|rag|agent|prompt)\b/.test(normalized)) {
    return '/thumbnails/ai-ml.svg';
  }
  if (/\b(cloud|kubernetes|k8s|docker|devops|aws|gcp|azure|terraform|ci\/cd|container)\b/.test(normalized)) {
    return '/thumbnails/cloud-devops.svg';
  }
  if (/\b(sql|database|postgres|mysql|mongo|redis|data engineering|warehouse|etl)\b/.test(normalized)) {
    return '/thumbnails/database.svg';
  }
  if (/\b(react|frontend|front-end|web|html|css|tailwind|javascript|typescript|next\.js|ui|ux)\b/.test(normalized)) {
    return '/thumbnails/frontend-web.svg';
  }
  if (/\b(backend|back-end|api|rest|graphql|fastapi|django|spring|node|python|java|golang|rust)\b/.test(normalized)) {
    return '/thumbnails/backend-api.svg';
  }
  if (/\b(behavioral|interview|leadership|communication|soft skill|career|resume|hr)\b/.test(normalized)) {
    return '/thumbnails/interview-prep.svg';
  }

  return '/module-banner.png';
}
