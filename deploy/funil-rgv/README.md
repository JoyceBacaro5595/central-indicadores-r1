# Funil RGV Empresarial (página estática no Vercel)

Projeto Vercel: `funil-rgv-empresarial` (deploy a partir desta pasta, sem build).
`middleware.js` exige a senha guardada na variável `SITE_PASSWORD` do projeto.
Para trocar a senha: Vercel > funil-rgv-empresarial > Settings > Environment Variables, editar `SITE_PASSWORD` e fazer Redeploy.
`dados.json` é gerado pelo export do funil (HubSpot) e substituído a cada atualização.
