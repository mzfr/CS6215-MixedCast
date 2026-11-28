struct Animal { virtual ~Animal() = default; };
struct Cat : Animal { int cat = 1; };
struct Dog : Animal { long long padding[2] = {0, 0}; };

int main() {
  Animal *animal = new Dog;
  Cat *cat = static_cast<Cat *>(animal);
  int result = cat->cat;
  delete animal;
  return result;
}
