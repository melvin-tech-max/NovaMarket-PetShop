import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CarritoStorage } from './carrito-storage';

describe('CarritoStorage', () => {
  let service: CarritoStorage;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CarritoStorage);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});