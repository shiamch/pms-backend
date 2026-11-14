import { Repository } from 'typeorm'
import { User } from './user.entity'

export class UserService {
    constructor(private readonly userRepository: Repository<User>) {}

    /** Finds a user by email, including the password hash. */
    findByEmailWithPassword = (email: string) =>
        this.userRepository.findOne({
            where: { email },
            select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                password: true,
            },
        })

    /** Finds a user by id, without the password hash. */
    findById = (id: number) => this.userRepository.findOneBy({ id })
}
