import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateProfileDto } from './update-profile.dto';

describe('UpdateProfileDto', () => {
  it('normalizes handle to lowercase before validation', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      handle: 'Jane_Dev',
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
    expect(dto.handle).toBe('jane_dev');
  });

  it('rejects whitespace-only displayName after trim', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      displayName: '   ',
    });

    const errors = await validate(dto);

    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]?.property).toBe('displayName');
  });

  it('allows null for nullable profile fields', async () => {
    const dto = plainToInstance(UpdateProfileDto, {
      headline: null,
      bio: null,
      avatarUrl: null,
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
  });
});
