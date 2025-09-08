import express, { Request, Response } from 'express';
import cors from 'cors' // Por que já ativar CORS? Quando integrar o front, isso evita erro de navegador. 
// Mantém simples e previsível.
import { PrismaClient, Prisma } from '@prisma/client'
import { z, ZodError } from 'zod'

// Cria uma instância da aplicação Express
const app = express();
const prisma = new PrismaClient()

// CORS básico para dev (front em Vite)
app.use(cors({ origin: 'http://localhost:5173' }))
app.use(express.json()) // necessário para ler req.body em JSON

// Rota simples só para conferir se o servidor está no ar
app.get('/', (_req: Request, res: Response) => {
    res.json({ ok: true, msg: 'API de Produtos no ar!' })
})

/**
 * GET /api/products
 * - Busca todos os produtos direto no banco via Prisma
 * - Retorna um array de produtos
 */
app.get('/api/products', async (_req: Request, res: Response) => {
    try {
        const products = await prisma.product.findMany()
        return res.status(200).json(products)
    } catch (error) {
        // Se algo der errado (ex.: banco fora do ar), avisamos com 500
        return res.status(500).json({ error: 'Erro ao listar produtos' })
    }
})

/**
 * GET /api/products/:id
 * - Converte o :id da URL para número
 * - Se o produto existir, retorna 200 com o produto
 * - Se não existir, retorna 404 com uma mensagem clara
 * - Se o id for inválido (NaN, negativo), retorna 400
 */
app.get('/api/products/:id', async (req: Request, res: Response) => {
    const id = Number(req.params.id)

    // Validação simples do ID (evita NaN e números inválidos)
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID inválido. Use um inteiro positivo.' })
    }

    try {
        const product = await prisma.product.findUnique({ where: { id } })

        if (!product) {
            return res.status(404).json({ error: 'Produto não encontrado' })
        }

        return res.status(200).json(product)
    } catch (error) {
        return res.status(500).json({ error: 'Erro ao buscar produto' })
    }
})

/**
 * Schemas Zod
 * - createProductSchema: criação (campos obrigatórios)
 * - updateProductSchema: atualização parcial (todos opcionais)
 */
// Schema de criação de produto
export const createProductSchema = z.object({
    title: z.string().min(3, 'Título deve ter pelo menos 3 caracteres'),
    description: z.string().min(10, 'Descrição deve ter pelo menos 10 caracteres'),
    // coerce: tenta converter "2800" (string) em número antes de validar positive()
    price: z.coerce.number().positive('Preço deve ser maior que zero'),
    imageUrl: z.string().min(1, 'imageUrl não pode ser vazio'),
    isFeatured: z.coerce.boolean().optional().default(false), // true/false/"true"/"false"
})

/**
 * POST /api/products — cria com validação
 */
app.post('/api/products', async (req: Request, res: Response) => {
    try {
        const data = createProductSchema.parse(req.body) // valida e transforma
        const newProduct = await prisma.product.create({ data })
        return res.status(201).json(newProduct)
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                error: 'Payload inválido',
                issues: error.issues.map((e) => ({
                    path: e.path.join('.'),
                    message: e.message,
                })),
            })
        }
        console.error('POST /api/products error:', error)
        return res.status(500).json({ error: 'Erro interno no servidor ao criar produto' })
    }
})

const updateProductSchema = createProductSchema.partial()

/**
 * PUT /api/products/:id — atualização parcial com validação
 */
app.put('/api/products/:id', async (req: Request, res: Response) => {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID inválido. Use um inteiro positivo.' })
    }

    try {
        const data = updateProductSchema.parse(req.body) // valida parciais
        const updated = await prisma.product.update({ where: { id }, data })
        return res.status(200).json(updated)
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                error: 'Payload inválido',
                issues: error.issues.map((e) => ({
                    path: e.path.join('.'),
                    message: e.message,
                })),
            })
        }
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
            return res.status(404).json({ error: 'Produto não encontrado' })
        }
        console.error(`PUT /api/products/${req.params.id} error:`, error)
        return res.status(500).json({ error: 'Erro interno do servidor ao atualizar produto' })
    }
})

/**
 * DELETE /api/products/:id — remove item (204 se ok)
 */
app.delete('/api/products/:id', async (req: Request, res: Response) => {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID inválido. Use um inteiro positivo.' })
    }

    try {
        await prisma.product.delete({ where: { id } })
        return res.status(204).send() // sucesso sem body
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
            return res.status(404).json({ error: 'Produto não encontrado' })
        }
        console.error(`DELETE /api/products/${req.params.id} error:`, error)
        return res.status(500).json({ error: 'Erro interno ao deletar produto' })
    }
})

// Define a porta em que o servidor vai rodar
// Usamos 3001 para não conflitar com o front-end (que geralmente usa 3000 ou 5173)
const PORT = 3001;

// Inicia o servidor e o faz "escutar" por requisições na porta definida
app.listen(PORT, () => {
    console.log(`🚀 Servidor rodando com sucesso em http://localhost:${PORT}`);
});

