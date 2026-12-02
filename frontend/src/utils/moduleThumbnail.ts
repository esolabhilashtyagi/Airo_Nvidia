export function getModuleThumbnail(title?: string | null): string {
  const normalized = (title ?? '').toLowerCase();

  if (/\b(dsa|data structures?|algorithms?|graphs?|trees?|dynamic programming|leetcode|sorting|searching)\b/.test(normalized)) {
    return '/module-banner.png';
  }
  if (/\b(system design|architectures?|distributed|microservices?|scalab\w*|caching|load balanc\w*|kafka|queue)\b/.test(normalized)) {
    return '/thumbnails/system-design.svg';
  }
  if (/\b(ai|ml|machine learning|deep learning|generative|llm|llms|neural|nlp|rag|agents?|prompt\w*|pytorch|tensorflow)\b/.test(normalized)) {
    return '/thumbnails/ai-ml.svg';
  }
  if (/\b(cloud|kubernetes|k8s|docker|devops|aws|gcp|azure|terraform|ci\/cd|containers?|linux|deployment)\b/.test(normalized)) {
    return '/thumbnails/cloud-devops.svg';
  }
  if (/\b(sql|databases?|postgres\w*|mysql|mongo\w*|redis|data engineering|warehouse|etl|nosql)\b/.test(normalized)) {
    return '/thumbnails/database.svg';
  }
  if (/\b(react|frontend|front-end|web|html|css|tailwind|javascript|typescript|next\.js|ui|ux|angular|vue)\b/.test(normalized)) {
    return '/thumbnails/frontend-web.svg';
  }
  if (/\b(backend|back-end|apis?|rest|graphql|fastapi|django|spring|node\w*|python|java|golang|rust|c\+\+|security|auth|oauth)\b/.test(normalized)) {
    return '/thumbnails/backend-api.svg';
  }
  if (/\b(behavioral|interviews?|leadership|communication|soft skills?|career|resume|hr|mock)\b/.test(normalized)) {
    return '/thumbnails/interview-prep.svg';
  }

  return '/module-banner.png';
}
