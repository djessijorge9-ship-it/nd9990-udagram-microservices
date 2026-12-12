import {Table, Column, Model, PrimaryKey, CreatedAt, UpdatedAt} from 'sequelize-typescript';

@Table
export class User extends Model<User, {email: string, passwordHash: string}> {
  @PrimaryKey
  @Column
  public email!: string;

  @Column
  public passwordHash!: string;

  @Column
  @CreatedAt
  public createdAt!: Date;

  @Column
  @UpdatedAt
  public updatedAt!: Date;

  short() {
    return {
      email: this.email,
    };
  }
}
