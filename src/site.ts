/** Shree's public details. An empty value is left off the live site and marked in review builds. */
export const contact = {
  email: 'uiuxwithshree@gmail.com',
  linkedin: 'https://linkedin.com/in/shree-chaurasia',
  behance: 'https://www.behance.net/shreechaurasia',
  resume: '/shree_chaurasia_product_designer_resume.pdf',
  /** Web3Forms sends the contact form to Shree's inbox. This key is meant to be public. */
  web3forms: '76da9979-038b-4f6a-81d9-c8a55db66815',
};
/** Review builds (npm run review) show labelled gaps where something is still missing. */
export const review = import.meta.env.PUBLIC_REVIEW === '1';
